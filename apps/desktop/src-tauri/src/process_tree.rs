use std::io;
use std::process::ExitStatus;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};

pub(crate) const POLL_INTERVAL: Duration = Duration::from_millis(50);
pub(crate) const KILL_CONFIRMATION_GRACE: Duration = Duration::from_secs(5);
pub(crate) const OUTPUT_DRAIN_GRACE: Duration = Duration::from_secs(2);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum TerminationReason {
    Cancelled,
    TimedOut,
}

pub(crate) struct ProcessWaitOutcome {
    pub(crate) exit_status: Option<ExitStatus>,
    pub(crate) termination: Option<TerminationReason>,
    pub(crate) wait_error: Option<String>,
    pub(crate) kill_deadline: Option<Instant>,
}

pub(crate) struct ProcessTreeChild {
    child: std::process::Child,
    #[cfg(windows)]
    job: Option<windows_job::WindowsJob>,
    #[cfg(unix)]
    pgid: Option<i32>,
}

impl ProcessTreeChild {
    pub(crate) fn new(child: std::process::Child) -> Self {
        #[cfg(windows)]
        {
            let job = windows_job::WindowsJob::assign(&child).ok();
            Self { child, job }
        }
        #[cfg(unix)]
        {
            let pgid = i32::try_from(child.id()).ok().filter(|pgid| *pgid > 0);
            Self { child, pgid }
        }
        #[cfg(not(any(windows, unix)))]
        {
            Self { child }
        }
    }

    pub(crate) fn tree_owned(&self) -> bool {
        #[cfg(windows)]
        {
            self.job.is_some()
        }
        #[cfg(unix)]
        {
            self.pgid.is_some()
        }
        #[cfg(not(any(windows, unix)))]
        {
            false
        }
    }

    pub(crate) fn try_wait(&mut self) -> io::Result<Option<ExitStatus>> {
        self.child.try_wait()
    }

    pub(crate) fn kill_direct(&mut self) {
        let _ = self.child.kill();
    }

    pub(crate) fn terminate_tree(&self) -> bool {
        #[cfg(windows)]
        {
            self.job
                .as_ref()
                .is_some_and(windows_job::WindowsJob::terminate)
        }
        #[cfg(unix)]
        {
            self.pgid.is_some_and(unix_process_group::terminate_group)
        }
        #[cfg(not(any(windows, unix)))]
        {
            false
        }
    }

    pub(crate) fn tree_terminated(&self) -> bool {
        #[cfg(windows)]
        {
            self.job
                .as_ref()
                .is_some_and(|job| job.active_processes() == Some(0))
        }
        #[cfg(unix)]
        {
            self.pgid
                .is_some_and(|pgid| !unix_process_group::group_exists(pgid))
        }
        #[cfg(not(any(windows, unix)))]
        {
            false
        }
    }

    pub(crate) fn close_tree(&mut self) {
        #[cfg(windows)]
        {
            self.job = None;
        }
        #[cfg(unix)]
        {
            self.pgid = None;
        }
    }
}

fn lock(process: &Mutex<ProcessTreeChild>) -> std::sync::MutexGuard<'_, ProcessTreeChild> {
    match process.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

pub(crate) fn try_wait(process: &Mutex<ProcessTreeChild>) -> io::Result<Option<ExitStatus>> {
    lock(process).try_wait()
}

pub(crate) fn tree_owned(process: &Mutex<ProcessTreeChild>) -> bool {
    lock(process).tree_owned()
}

pub(crate) fn tree_terminated(process: &Mutex<ProcessTreeChild>) -> bool {
    lock(process).tree_terminated()
}

pub(crate) fn terminate_now(process: &Mutex<ProcessTreeChild>) {
    let mut process = lock(process);
    if !process.terminate_tree() {
        process.kill_direct();
    }
}

pub(crate) fn close_process_tree(process: &Mutex<ProcessTreeChild>) {
    lock(process).close_tree();
}

pub(crate) fn wait_for_child_exit(
    process: &Mutex<ProcessTreeChild>,
    deadline: Instant,
) -> Option<ExitStatus> {
    loop {
        match try_wait(process) {
            Ok(Some(status)) => return Some(status),
            Err(_) => return None,
            Ok(None) => {}
        }
        if Instant::now() >= deadline {
            return None;
        }
        thread::sleep(POLL_INTERVAL);
    }
}

pub(crate) fn wait_for_tree_termination(
    process: &Mutex<ProcessTreeChild>,
    deadline: Instant,
) -> bool {
    loop {
        if tree_terminated(process) {
            return true;
        }
        if Instant::now() >= deadline {
            return false;
        }
        thread::sleep(POLL_INTERVAL);
    }
}

pub(crate) fn settle_tree_after_exit(process: &Mutex<ProcessTreeChild>, grace: Duration) -> bool {
    {
        let process = lock(process);
        if !process.tree_owned() {
            return false;
        }
        if process.tree_terminated() {
            return true;
        }
    }
    terminate_now(process);
    wait_for_tree_termination(process, Instant::now() + grace)
}

pub(crate) fn settle_process_tree(
    process: &Mutex<ProcessTreeChild>,
    termination: Option<TerminationReason>,
    kill_deadline: Option<Instant>,
    grace: Duration,
) -> bool {
    match termination {
        Some(_) => {
            if !tree_owned(process) {
                return false;
            }
            let deadline = kill_deadline.unwrap_or_else(|| Instant::now() + grace);
            wait_for_tree_termination(process, deadline)
        }
        None => settle_tree_after_exit(process, grace),
    }
}

pub(crate) fn monitor_process(
    process: &Mutex<ProcessTreeChild>,
    cancel: &AtomicBool,
    timeout_seconds: i64,
) -> ProcessWaitOutcome {
    let deadline = Instant::now() + Duration::from_secs(timeout_seconds.max(1) as u64);
    let mut termination: Option<TerminationReason> = None;
    let mut kill_deadline: Option<Instant> = None;
    let mut exit_status = None;
    let mut wait_error = None;

    loop {
        match try_wait(process) {
            Ok(Some(status)) => {
                exit_status = Some(status);
                break;
            }
            Ok(None) => {}
            Err(error) => {
                wait_error = Some(error.to_string());
                terminate_now(process);
                kill_deadline = Some(Instant::now() + KILL_CONFIRMATION_GRACE);
                break;
            }
        }

        if termination.is_none() {
            let now = Instant::now();
            if cancel.load(Ordering::SeqCst) {
                termination = Some(TerminationReason::Cancelled);
                terminate_now(process);
                kill_deadline = Some(now + KILL_CONFIRMATION_GRACE);
            } else if now >= deadline {
                termination = Some(TerminationReason::TimedOut);
                terminate_now(process);
                kill_deadline = Some(now + KILL_CONFIRMATION_GRACE);
            }
        }

        if kill_deadline.is_some_and(|deadline| Instant::now() >= deadline) {
            break;
        }

        thread::sleep(POLL_INTERVAL);
    }

    if exit_status.is_some() && termination.is_none() && cancel.load(Ordering::SeqCst) {
        termination = Some(TerminationReason::Cancelled);
        terminate_now(process);
        kill_deadline = Some(Instant::now() + KILL_CONFIRMATION_GRACE);
    }

    ProcessWaitOutcome {
        exit_status,
        termination,
        wait_error,
        kill_deadline,
    }
}

pub(crate) fn recv_before<T>(
    receiver: &std::sync::mpsc::Receiver<T>,
    deadline: Instant,
) -> Option<T> {
    let remaining = deadline.checked_duration_since(Instant::now())?;
    receiver.recv_timeout(remaining).ok()
}

#[cfg(windows)]
mod windows_job {
    use std::ffi::c_void;
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;
    use std::ptr;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        JOBOBJECT_BASIC_ACCOUNTING_INFORMATION, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JobObjectBasicAccountingInformation, JobObjectExtendedLimitInformation,
        QueryInformationJobObject, SetInformationJobObject, TerminateJobObject,
    };

    pub(super) struct WindowsJob {
        handle: usize,
    }

    impl WindowsJob {
        pub(super) fn assign(child: &Child) -> Result<Self, String> {
            let handle = unsafe { CreateJobObjectW(ptr::null(), ptr::null()) };
            if handle.is_null() {
                return Err(format!(
                    "CreateJobObjectW failed: {}",
                    std::io::Error::last_os_error()
                ));
            }
            let job = Self {
                handle: handle as usize,
            };
            let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let set_ok = unsafe {
                SetInformationJobObject(
                    job.raw_handle(),
                    JobObjectExtendedLimitInformation,
                    &limits as *const _ as *const c_void,
                    std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                )
            };
            if set_ok == 0 {
                return Err(format!(
                    "SetInformationJobObject failed: {}",
                    std::io::Error::last_os_error()
                ));
            }
            let assigned = unsafe {
                AssignProcessToJobObject(job.raw_handle(), child.as_raw_handle() as HANDLE)
            };
            if assigned == 0 {
                return Err(format!(
                    "AssignProcessToJobObject failed: {}",
                    std::io::Error::last_os_error()
                ));
            }
            Ok(job)
        }

        fn raw_handle(&self) -> HANDLE {
            self.handle as HANDLE
        }

        pub(super) fn terminate(&self) -> bool {
            unsafe { TerminateJobObject(self.raw_handle(), 1) != 0 }
        }

        pub(super) fn active_processes(&self) -> Option<u32> {
            let mut info = JOBOBJECT_BASIC_ACCOUNTING_INFORMATION::default();
            let ok = unsafe {
                QueryInformationJobObject(
                    self.raw_handle(),
                    JobObjectBasicAccountingInformation,
                    &mut info as *mut _ as *mut c_void,
                    std::mem::size_of::<JOBOBJECT_BASIC_ACCOUNTING_INFORMATION>() as u32,
                    ptr::null_mut(),
                )
            };
            if ok == 0 {
                None
            } else {
                Some(info.ActiveProcesses)
            }
        }
    }

    impl Drop for WindowsJob {
        fn drop(&mut self) {
            if self.handle != 0 {
                let handle = self.handle as HANDLE;
                self.handle = 0;
                unsafe {
                    CloseHandle(handle);
                }
            }
        }
    }
}

#[cfg(unix)]
mod unix_process_group {
    use std::io;

    unsafe extern "C" {
        fn kill(pid: i32, sig: i32) -> i32;
    }

    const SIGKILL: i32 = 9;
    const ESRCH: i32 = 3;

    pub(super) fn terminate_group(pgid: i32) -> bool {
        if pgid <= 0 {
            return false;
        }
        unsafe { kill(-pgid, SIGKILL) == 0 }
    }

    pub(super) fn group_exists(pgid: i32) -> bool {
        if pgid <= 0 {
            return false;
        }
        let result = unsafe { kill(-pgid, 0) };
        if result == 0 {
            true
        } else {
            io::Error::last_os_error().raw_os_error() != Some(ESRCH)
        }
    }
}
