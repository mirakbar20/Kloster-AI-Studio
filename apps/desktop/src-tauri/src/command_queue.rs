//! Runs the commands of the interface away from the thread of the window. Tauri calls a command that
//! is not `async` on that thread, where a search or a slow Git would freeze the window. Waiting for
//! the database does the same, so quick commands go here too.

use std::sync::Mutex;
use std::sync::mpsc::{self, Receiver, Sender};
use std::time::Duration;
use tauri::Runtime;
use tauri::ipc::Invoke;

type Job = Box<dyn FnOnce() + Send>;

/// These only read the project and change nothing, so they need no place in the order.
const READS_BESIDE_THE_QUEUE: &[&str] = &[
    "build_project_context_snapshot",
    "get_git_diff",
    "get_git_status",
    "get_project_info",
    "list_directory",
    "read_file_preview",
    "read_project_attachment",
    "search_project_files",
];

/// One thread that does the jobs one after another, in the order they came.
pub(crate) struct CommandQueue {
    jobs: Mutex<Option<Sender<Job>>>,
    finished: Mutex<Receiver<()>>,
}

impl CommandQueue {
    pub(crate) fn start() -> std::io::Result<Self> {
        let (jobs, waiting) = mpsc::channel::<Job>();
        let (done, finished) = mpsc::channel();
        std::thread::Builder::new()
            .name("commands".to_string())
            .spawn(move || {
                for job in waiting {
                    job();
                }
                let _ = done.send(());
            })?;

        Ok(Self {
            jobs: Mutex::new(Some(jobs)),
            finished: Mutex::new(finished),
        })
    }

    /// False when the app is closing and takes no more jobs.
    fn add(&self, job: impl FnOnce() + Send + 'static) -> bool {
        self.jobs
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .as_ref()
            .is_some_and(|jobs| jobs.send(Box::new(job)).is_ok())
    }

    /// Lets the jobs that already came end, so that closing the window does not cut off a write.
    pub(crate) fn finish(&self, patience: Duration) -> bool {
        self.jobs
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .take();
        self.finished
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .recv_timeout(patience)
            .is_ok()
    }

    pub(crate) fn handle<R: Runtime>(
        &self,
        invoke: Invoke<R>,
        handler: impl FnOnce(Invoke<R>) -> bool + Send + 'static,
    ) {
        let command = invoke.message.command().to_string();
        let beside = READS_BESIDE_THE_QUEUE.contains(&command.as_str());
        let resolver = invoke.resolver.clone();
        let work = move || {
            if !handler(invoke) {
                resolver.reject(format!("Command {command} not found"));
            }
        };

        if beside {
            tauri::async_runtime::spawn_blocking(work);
        } else {
            self.add(work);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    const PATIENCE: Duration = Duration::from_secs(10);

    #[test]
    fn jobs_run_in_order_on_another_thread() {
        let queue = CommandQueue::start().expect("queue");
        let seen = Arc::new(Mutex::new(Vec::new()));
        for number in 0..100 {
            let seen = Arc::clone(&seen);
            assert!(queue.add(move || {
                seen.lock()
                    .expect("seen")
                    .push((number, std::thread::current().id()));
            }));
        }
        assert!(queue.finish(PATIENCE));

        let seen = seen.lock().expect("seen");
        assert!(seen.iter().map(|(number, _)| *number).eq(0..100));
        let here = std::thread::current().id();
        assert!(seen.iter().all(|(_, thread)| *thread != here));
    }

    #[test]
    fn adding_does_not_wait_for_a_slow_job() {
        let queue = CommandQueue::start().expect("queue");
        let (release, held) = mpsc::channel::<()>();
        assert!(queue.add(move || held.recv().expect("release")));
        assert!(queue.add(|| {}));

        // Both calls came back while the first job still waits for this line.
        release.send(()).expect("held");
        assert!(queue.finish(PATIENCE));
    }

    #[test]
    fn closing_gives_up_on_a_stuck_job_and_takes_no_more() {
        let queue = CommandQueue::start().expect("queue");
        let (release, held) = mpsc::channel::<()>();
        assert!(queue.add(move || {
            let _ = held.recv();
        }));
        assert!(!queue.finish(Duration::ZERO));
        assert!(!queue.add(|| {}));
        drop(release);
    }
}
