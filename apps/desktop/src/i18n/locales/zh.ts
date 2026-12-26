import { enCount } from "@/i18n/translate";
import type { Messages } from "@/i18n";
export const zh: Messages = {
  chat: {
    conversation: "\u5BF9\u8BDD",
    task: "\u4EFB\u52A1",
    you: "\u4F60",
    model: "\u6A21\u578B",
    title: "\u4EFB\u52A1\u540D\u79F0",
    rename: "\u91CD\u547D\u540D\u4EFB\u52A1",
    remove: "\u5220\u9664\u4EFB\u52A1",
    removeQuestion: "\u5220\u9664\u6B64\u4EFB\u52A1\uFF1F",
    removeDetail:
      "\u5220\u9664\u6B64\u4EFB\u52A1\u53CA\u5176\u6D88\u606F\uFF1F\u6B64\u64CD\u4F5C\u4E0D\u53EF\u64A4\u9500\u3002",
    keep: "\u4FDD\u7559",
    previewTitle: "\u684C\u9762\u5E94\u7528\u7A0B\u5E8F\u4E2D\u8FD0\u884C\u4EFB\u52A1",
    previewDetail:
      "\u6B64\u6D4F\u89C8\u5668\u9884\u89C8\u4E0D\u4F1A\u53D1\u9001\u4EFB\u4F55\u5185\u5BB9\uFF0C\u4E5F\u4E0D\u4F1A\u751F\u6210\u865A\u6784\u7684\u56DE\u7B54\u3002",
    loadingProject: "\u6B63\u5728\u52A0\u8F7D\u9879\u76EE\u2026",
    openProjectTitle: "\u8BF7\u5148\u6253\u5F00\u9879\u76EE",
    openProjectDetail:
      "\u6BCF\u4E2A\u4EFB\u52A1\u90FD\u5C5E\u4E8E\u4E00\u4E2A\u9879\u76EE\u6587\u4EF6\u5939\u3002\u8BF7\u9009\u62E9\u6587\u4EF6\u5939\uFF0C\u7136\u540E\u7F16\u5199\u4EFB\u52A1\u3002",
    openProject: "\u6253\u5F00\u9879\u76EE",
    newTask: (project: string) => `在 ${project} 中创建新任务`,
    newTaskDetail:
      "\u8BF4\u51FA\u8981\u6784\u5EFA\u3001\u4FEE\u590D\u6216\u89E3\u91CA\u7684\u5185\u5BB9\u3002\u4EFB\u52A1\u5C06\u4FDD\u5B58\u5728\u672C\u8BA1\u7B97\u673A\u4E0A\u3002",
    loading: "\u6B63\u5728\u52A0\u8F7D\u5BF9\u8BDD\u2026",
    empty:
      "\u6682\u65E0\u6D88\u606F\u3002\u8BF4\u51FA\u8981\u6784\u5EFA\u3001\u4FEE\u590D\u6216\u89E3\u91CA\u7684\u5185\u5BB9\u3002",
    agentWorking:
      "Kloster \u6B63\u5728\u5DE5\u4F5C\u3002\u66F4\u6539\u548C\u547D\u4EE4\u4ECD\u5F85\u60A8\u7684\u6279\u51C6\u3002",
    workingElsewhere:
      "Kloster \u4ECD\u5728\u5904\u7406\u53E6\u4E00\u9879\u4EFB\u52A1\u3002\u5B8C\u6210\u540E\u53EF\u53D1\u9001\u6B64\u6D88\u606F\u3002",
    finishFirst:
      "\u5728\u53D1\u9001\u4E0B\u4E00\u6761\u6D88\u606F\u524D\uFF0C\u8BF7\u5B8C\u6210\u6216\u505C\u6B62\u4E0A\u8FF0\u4EFB\u52A1\u3002",
    dismissError: "\u9690\u85CF\u6B64\u9519\u8BEF",
    dismissNotice: "\u9690\u85CF\u6B64\u6D88\u606F",
    attachmentsOnly: "\u4EC5\u53D1\u9001\u4E86\u6587\u4EF6\u3002",
    partOfFile: "\u6587\u4EF6\u7684\u4E00\u90E8\u5206",
    notFinished: "\u672A\u5B8C\u6210",
    stopped: "\u5DF2\u505C\u6B62",
    failed: "\u5931\u8D25",
    noText: "\u6A21\u578B\u672A\u8FD4\u56DE\u4EFB\u4F55\u6587\u672C\u3002",
    lengthLimit:
      "\u6A21\u578B\u5728\u6B64\u5904\u505C\u6B62\uFF0C\u56E0\u4E3A\u7B54\u6848\u5DF2\u8FBE\u5230\u957F\u5EA6\u9650\u5236\u3002",
    continueAnswer: "\u7EE7\u7EED\u56DE\u7B54",
    retry: "\u91CD\u8BD5",
    writing: "\u6B63\u5728\u64B0\u5199...",
    waiting: "\u7B49\u5F85\u7B2C\u4E00\u4E2A\u8BCD...",
    problems: {
      needsProject: "\u53D1\u9001\u6D88\u606F\u524D\u8BF7\u5148\u6253\u5F00\u9879\u76EE\u3002",
      needsModel:
        "\u8BF7\u5148\u9009\u62E9\u5DF2\u8FDE\u63A5\u7684\u6A21\u578B\uFF0C\u7136\u540E\u53D1\u9001\u6D88\u606F\u3002",
      runLoading: "\u7A0D\u7B49\uFF0C\u4EFB\u52A1\u4ECD\u5728\u52A0\u8F7D\u4E2D\u3002",
      busy: "\u5728\u53D1\u9001\u65B0\u6D88\u606F\u524D\uFF0C\u8BF7\u505C\u6B62\u5F53\u524D\u56DE\u7B54\u3002",
      loading: "\u7A0D\u7B49\uFF0C\u5BF9\u8BDD\u4ECD\u5728\u52A0\u8F7D\u4E2D\u3002",
      notLoaded:
        "\u6B64\u5BF9\u8BDD\u65E0\u6CD5\u52A0\u8F7D\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u5B83\u3002",
      cannotSend: "\u76EE\u524D\u65E0\u6CD5\u53D1\u9001\u3002",
      retryBusy:
        "\u8BF7\u5148\u9009\u62E9\u6A21\u578B\u5E76\u505C\u6B62\u5F53\u524D\u56DE\u7B54\uFF0C\u7136\u540E\u91CD\u8BD5\u3002",
      retryLatest: "\u53EA\u80FD\u91CD\u8BD5\u6700\u65B0\u7684\u56DE\u7B54\u3002",
      retryNothing: "\u6CA1\u6709\u53EF\u91CD\u8BD5\u7684\u6D88\u606F\u3002",
      removeBusy:
        "\u5728\u5220\u9664\u4EFB\u52A1\u524D\uFF0C\u8BF7\u505C\u6B62\u8BE5\u4EFB\u52A1\u3002",
      emptyTitle: "\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A\u3002",
      alreadyAnswering:
        "\u6B63\u5728\u64B0\u5199\u7B54\u6848\u3002\u8BF7\u5148\u505C\u6B62\u5B83\u3002",
      alreadyRunning:
        "\u6B64\u4EFB\u52A1\u6B63\u5728\u5904\u7406\u4E2D\u3002\u8BF7\u5148\u5B8C\u6210\u6216\u505C\u6B62\u5B83\u3002",
      refused:
        "\u8BE5\u6A21\u578B\u62D2\u7EDD\u56DE\u7B54\u6B64\u95EE\u9898\u3002\u8BF7\u4FEE\u6539\u8BF7\u6C42\u6216\u9009\u62E9\u5176\u4ED6\u6A21\u578B\u3002",
      invalidAnswer:
        "\u670D\u52A1\u56E0\u7B54\u6848\u65E0\u6548\u800C\u7ED3\u675F\u3002\u8BF7\u91CD\u8BD5\u3002",
    },
  },
  commands: {
    newCommand: "\u65B0\u547D\u4EE4",
    program: "\u7A0B\u5E8F",
    programDetail: "\u4EC5\u540D\u79F0\uFF0C\u4F8B\u5982 pnpm",
    arguments: "\u53C2\u6570",
    argumentsDetail: "\u6BCF\u884C\u4E00\u4E2A",
    folder: "\u6587\u4EF6\u5939",
    folderDetail: "\u9879\u76EE\u5185",
    reason: "\u539F\u56E0",
    reasonPlaceholder: "\u8FD0\u884C\u6D4B\u8BD5",
    add: "\u6DFB\u52A0\u547D\u4EE4",
    adding: "\u6B63\u5728\u6DFB\u52A0\u2026",
    enterProgram: "\u8F93\u5165\u4E00\u4E2A\u7A0B\u5E8F\u540D\u79F0\u3002",
    loading: "\u6B63\u5728\u52A0\u8F7D\u547D\u4EE4\u2026",
    loadingOne: "\u6B63\u5728\u52A0\u8F7D\u547D\u4EE4\u2026",
    none: "\u6682\u65E0\u547D\u4EE4\u3002Kloster \u548C\u60A8\u7684\u547D\u4EE4\u5C06\u663E\u793A\u5728\u6B64\u5E76\u7B49\u5F85\u6279\u51C6\u3002",
    history: "\u547D\u4EE4\u5386\u53F2",
    inFolder: (path: string) =>
      path === "." ? "\u9879\u76EE\u6587\u4EF6\u5939" : `文件夹 ${path}`,
    status: {
      pending: "\u7B49\u5F85",
      running: "\u8FD0\u884C\u4E2D",
      completed: "\u5B8C\u6210",
      failed: "\u5931\u8D25",
      cancelled: "\u5DF2\u505C\u6B62",
      timed_out: "\u65F6\u95F4\u8017\u5C3D",
      rejected: "\u88AB\u62D2\u7EDD",
    },
    warning:
      "\u8BF7\u68C0\u67E5\u7A0B\u5E8F\u53CA\u6240\u6709\u53C2\u6570\u3002\u547D\u4EE4\u53EF\u8BBF\u95EE\u9879\u76EE\u5916\u90E8\u7684\u6587\u4EF6\u548C\u7F51\u7EDC\u3002\u8FD0\u884C\u524D\u5C06\u518D\u6B21\u8BE2\u95EE\u60A8\u7684\u7CFB\u7EDF\u3002",
    approveAndRun: "\u6279\u51C6\u5E76\u8FD0\u884C",
    reject: "\u62D2\u7EDD",
    exitCode: (code: number) => `代码 ${code}`,
    tests: "\u6D4B\u8BD5",
    testSummary: "\u6D4B\u8BD5\u7ED3\u679C",
    passed: (count: number) => `${count} 通过`,
    failed: (count: number) => `${count} 失败`,
    ignored: (count: number) => `${count} 忽略`,
    skipped: (count: number) => `${count} 跳过`,
    failedTests: "\u6D4B\u8BD5\u5931\u8D25",
    moreFailures: (count: number) => `以及 ${count} 更多`,
    receiving: "\u8F93\u51FA\u6B63\u5728\u751F\u6210\u4E2D\u2026",
    waitingOutput: "\u8FD0\u884C\u4E2D\u3002\u6682\u65E0\u8F93\u51FA\u3002",
    truncated: "\u4EC5\u4FDD\u7559\u8F93\u51FA\u524D 256 KiB\u3002",
    review: "\u68C0\u67E5\u547D\u4EE4",
    argumentList: "\u547D\u4EE4\u53C2\u6570",
    shownInFull: (count: number, characters: string) =>
      `${enCount(count, "\u53C2\u6570", "\u53C2\u6570")}，${characters} 个字符，以完整形式显示`,
    output: "\u8F93\u51FA",
    errorOutput: "\u9519\u8BEF",
    empty: "(\u7A7A)",
  },
  common: {
    cancel: "\u53D6\u6D88",
    close: "\u5173\u95ED",
    dismiss: "\u5FFD\u7565",
    stop: "\u505C\u6B62",
    save: "\u4FDD\u5B58",
    tryAgain: "\u91CD\u8BD5",
    copy: "\u590D\u5236",
    copied: "\u5DF2\u590D\u5236",
    copyCode: "\u590D\u5236\u4EE3\u7801",
    working: "\u6B63\u5728\u5904\u7406\u2026",
    loadingView: "\u52A0\u8F7D\u4E2D",
    optional: "\u53EF\u9009",
    timeUnknown: "\u65F6\u95F4\u672A\u77E5",
    unknown: "\u672A\u77E5",
    desktopOnly:
      "\u6B64\u529F\u80FD\u4EC5\u9002\u7528\u4E8E Kloster \u684C\u9762\u5E94\u7528\u3002",
    justNow: "\u521A\u521A",
    minutesAgo: (count: number) => `${count}分钟前`,
    hoursAgo: (count: number) => `${count}小时前`,
    daysAgo: (count: number) => `${count}天前`,
  },
  composer: {
    form: "\u65B0\u4EFB\u52A1",
    taskText: "\u4EFB\u52A1\u6587\u672C",
    placeholder: "需要做什么？例如：修复登录页面的错误",
    replyPlaceholder: "\u5199\u4E0B\u4E0B\u4E00\u6B65\u8981\u505A\u4EC0\u4E48",
    mode: "\u5982\u4F55\u64CD\u4F5C",
    modes: {
      ask: {
        name: "\u63D0\u95EE",
        line: "\u56DE\u7B54\u60A8\u7684\u95EE\u9898\u3002\u4EC5\u67E5\u770B\u60A8\u6DFB\u52A0\u7684\u6587\u4EF6\u3002",
      },
      edit: {
        name: "\u7F16\u8F91",
        line: "\u5EFA\u8BAE\u5BF9\u6587\u4EF6\u8FDB\u884C\u4FEE\u6539\u3002\u60A8\u9700\u8981\u6279\u51C6\u8FD9\u4E9B\u66F4\u6539\u3002",
      },
      agent: {
        name: "\u4EE3\u7406",
        line: "\u5206\u6B65\u5DE5\u4F5C\u3002\u5728\u6BCF\u6B21\u66F4\u6539\u548C\u547D\u4EE4\u524D\u90FD\u4F1A\u8BE2\u95EE\u60A8\u3002",
      },
    },
    addFile: "\u6DFB\u52A0\u6587\u4EF6",
    addFileUnavailable: "\u5F53\u524D\u65E0\u6CD5\u6DFB\u52A0\u6587\u4EF6\u3002",
    removeFile: (name: string) => `删除 ${name}`,
    partOfFile: "\u4EC5\u5F00\u5934\u90E8\u5206",
    chooseFileTitle: "\u6DFB\u52A0\u9879\u76EE\u6587\u4EF6",
    send: "\u53D1\u9001",
    stopAnswer: "\u505C\u6B62\u56DE\u7B54",
    stopTask: "\u505C\u6B62\u4EFB\u52A1",
    enterHint:
      "Enter\u952E\u7528\u4E8E\u53D1\u9001\uFF0CShift+Enter \u5F00\u59CB\u65B0\u884C\u3002",
    needsApp:
      "\u5728\u684C\u9762\u5E94\u7528\u4E2D\u53D1\u9001\u529F\u80FD\u6709\u6548\u3002\u6B64\u9884\u89C8\u5185\u5BB9\u4E0D\u5305\u542B\u5B9E\u9645\u7B54\u6848\u3002",
    needsProject: "\u8BF7\u5148\u6253\u5F00\u9879\u76EE\u3002",
    needsModel: "\u8BF7\u5148\u8FDE\u63A5\u6A21\u578B\u3002",
    openSettings: "\u6253\u5F00\u8BBE\u7F6E",
    sensitiveFile:
      "\u5305\u542B\u5BC6\u7801\u6216\u5BC6\u94A5\u7684\u6587\u4EF6\uFF0C\u5982.env \u6587\u4EF6\uFF0C\u65E0\u6CD5\u6DFB\u52A0\u3002",
    binaryFile: "\u4EC5\u53EF\u6DFB\u52A0\u6587\u672C\u6587\u4EF6\u3002",
    sameFile: "\u8BE5\u6587\u4EF6\u5DF2\u6DFB\u52A0\u3002",
    tooManyFiles: "\u6700\u591A\u53EF\u6DFB\u52A0 4 \u4E2A\u6587\u4EF6\u3002",
    model: "\u6A21\u578B",
    noModel: "\u672A\u9009\u62E9",
    modelList: "\u6A21\u578B",
    modelsOf: (name: string) => `${name} 个模型`,
    loadingConnections: "\u6B63\u5728\u52A0\u8F7D...",
    connectionsFailed: "\u65E0\u6CD5\u68C0\u67E5\u5DF2\u8FDE\u63A5\u7684\u6A21\u578B",
    noConnections: "\u5C1A\u672A\u8FDE\u63A5\u4EFB\u4F55\u6A21\u578B",
    loadingModels: "\u6B63\u5728\u52A0\u8F7D\u6A21\u578B...",
    modelsFailed: "\u65E0\u6CD5\u52A0\u8F7D\u6A21\u578B",
    noModels: "\u6CA1\u6709\u53EF\u7528\u7684\u6A21\u578B",
    modelsNote:
      "\u5217\u8868\u6765\u81EA\u670D\u52A1\u672C\u8EAB\u3002\u5176\u4E2D\u5E76\u975E\u6240\u6709\u6A21\u578B\u90FD\u80FD\u6267\u884C\u4EFB\u52A1\u3002",
    manageModels: "\u6A21\u578B\u4E0E\u5BC6\u94A5...",
    autoPilotLabel: "\u81EA\u52A8\u9A7E\u9A76",
    autoPilotOn: "\u81EA\u52A8\u9A7E\u9A76\u5DF2\u5F00\u542F",
    autoPilotStatus:
      "\u81EA\u52A8\u9A7E\u9A76\u4F1A\u4E0D\u7ECF\u8BE2\u95EE\u81EA\u52A8\u6279\u51C6\u5E76\u6267\u884C\u64CD\u4F5C\u3002",
    autoPilotBusy: "\u81EA\u52A8\u9A7E\u9A76\u6B63\u5728\u6267\u884C\u64CD\u4F5C\u2026",
    autoPilotStopped: "\u81EA\u52A8\u9A7E\u9A76\u5DF2\u505C\u6B62",
    autoPilotDialogTitle: "\u5F00\u542F\u81EA\u52A8\u9A7E\u9A76\uFF1F",
    autoPilotDialogRisk:
      "\u81EA\u52A8\u9A7E\u9A76\u4F1A\u81EA\u52A8\u6279\u51C6 AI \u63D0\u51FA\u7684\u6587\u4EF6\u66F4\u6539\u5E76\u8FD0\u884C\u547D\u4EE4\uFF0C\u4E0D\u518D\u5148\u8BE2\u95EE\u60A8\u3002\u8FD9\u4E9B\u547D\u4EE4\u53EF\u80FD\u4FEE\u6539\u6216\u5220\u9664\u6587\u4EF6\u3001\u8BBF\u95EE\u4E92\u8054\u7F51\u6216\u5F71\u54CD\u9879\u76EE\u4E4B\u5916\u7684\u5185\u5BB9\u3002\u4F7F\u7528\u81EA\u52A8\u9A7E\u9A76\u7684\u5168\u90E8\u98CE\u9669\u7531\u60A8\u81EA\u884C\u627F\u62C5\u3002Kloster AI Studio \u53CA\u5176\u4F5C\u8005\u4E0D\u5BF9\u4EFB\u4F55\u6570\u636E\u4E22\u5931\u3001\u635F\u5BB3\u3001\u8D39\u7528\u6216\u5176\u4ED6\u540E\u679C\u8D1F\u8D23\u3002它还会批准 MCP 服务器的操作，Kloster 无法撤销这些操作。",
    autoPilotDialogAccept:
      "\u6211\u7406\u89E3\u98CE\u9669\u5E76\u627F\u62C5\u5168\u90E8\u8D23\u4EFB\u3002\u6211\u4E0D\u4F1A\u8FFD\u7A76 Kloster AI Studio \u53CA\u5176\u4F5C\u8005\u7684\u8D23\u4EFB\u3002",
    autoPilotDialogEnable: "\u5F00\u542F\u81EA\u52A8\u9A7E\u9A76",
    autoPilotSession:
      "\u81EA\u52A8\u9A7E\u9A76\u53EA\u5728\u6B64\u4EFB\u52A1\u4E2D\u3001\u5E76\u4E14\u4EFB\u52A1\u5728\u5C4F\u5E55\u4E0A\u6253\u5F00\u65F6\u5DE5\u4F5C\u3002\u5982\u679C\u64CD\u4F5C\u5931\u8D25\u3001\u60A8\u505C\u6B62\u4E86\u547D\u4EE4\u6216\u7ED3\u679C\u672A\u77E5\uFF0C\u5B83\u4F1A\u5173\u95ED\u3002\u8FBE\u5230\u6B65\u9AA4\u4E0A\u9650\u65F6\uFF0C\u5B83\u4F1A\u7B49\u5F85\u60A8\u3002\u5173\u95ED\u5E94\u7528\u540E\u4E5F\u4F1A\u5173\u95ED\u3002",
  },
  errors: {
    known: {
      mcp_connect_failed: "无法连接到 MCP 服务器。",
      mcp_timeout: "MCP 服务器没有及时响应。",
      mcp_call_failed: "MCP 服务器报告了错误。",
      mcp_server_not_found: "此 MCP 服务器已不存在。",
      mcp_server_disabled: "此 MCP 服务器已在设置中关闭。",
      mcp_secret_missing: "请重新输入已保存的值：未找到该值，或服务器已更改。",
      mcp_name_taken: "已有同名的服务器。",
      mcp_tool_not_found: "MCP 服务器没有这个工具。",
      invalid_mcp_server: "请检查名称、程序、参数和值。cmd 或 bash 等命令行外壳不能作为服务器。",
      invalid_mcp_address:
        "地址应类似 https://example.com/mcp。请把密钥放在请求头中，不要放在地址里。",
      invalid_skill: "请检查技能：需要名称、简短的使用时机说明和具体说明。",
      skill_not_found: "此技能已不存在。",
      skill_name_taken: "已有同名的技能。",
      skill_folder_empty: "此文件夹中没有 SKILL.md。",
      skill_file_not_found: "该技能没有这个文件。",
      provider_auth_failed:
        "\u670D\u52A1\u672A\u63A5\u53D7\u8BE5\u5BC6\u94A5\u3002\u8BF7\u68C0\u67E5\u5BC6\u94A5\u5E76\u91CD\u8BD5\u3002",
      provider_access_denied:
        "\u8BE5\u670D\u52A1\u62D2\u7EDD\u4E86\u8BBF\u95EE\u3002\u60A8\u6240\u5728\u7684\u5730\u533A\u3001\u8D26\u6237\u6216\u5BC6\u94A5\u53EF\u80FD\u65E0\u6743\u4F7F\u7528\u5B83\u3002",
      provider_rate_limited:
        "\u5411\u670D\u52A1\u53D1\u9001\u7684\u8BF7\u6C42\u8FC7\u591A\u3002\u8BF7\u7A0D\u7B49\u7247\u523B\u540E\u91CD\u8BD5\u3002",
      provider_no_credit:
        "\u60A8\u7684\u8D26\u6237\u4F59\u989D\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u4F7F\u7528\u6B64\u670D\u52A1\u3002\u5145\u503C\u540E\u91CD\u8BD5\u3002",
      ollama_not_running: "Ollama 未运行。请在这台电脑上启动它，然后重试。",
      ollama_no_models: "Ollama 中没有可以对话的模型。请在 Ollama 中下载一个，然后重试。",
      ollama_no_memory: "可用内存不足以运行此模型。请关闭其他程序或选择较小的模型。",
      sign_in_failed: "登录失败。请重试或粘贴密钥。",
      kloster_email_invalid: "这不像是电子邮箱地址。",
      kloster_code_wrong: "验证码错误或已过期。请检查或重新获取。",
      kloster_too_many_codes: "发送的验证码过多。请一小时后再试。",
      kloster_mail_failed: "无法发送验证码。请稍后重试。",
      kloster_signed_out: "请在设置中重新登录 Kloster。",
      kloster_blocked: "此 Kloster 账户已被封禁。请联系支持。",
      kloster_paused: "Kloster 模型暂时停用。请稍后重试或使用自己的密钥。",
      kloster_month_limit: "Kloster 模型已达到本月上限。请使用自己的密钥。",
      kloster_free_limit: "本月面向所有人的免费额度已用完。请选择其他服务的模型。",
      kloster_plan_needed: "免费额度不适用于此模型。请从“可用免费额度”组中选择模型。",
      kloster_credits_used_up: "额度不足以完成此请求。请选择更便宜的模型或等到明天。",
      kloster_credits_held: "另一个任务正在使用您的额度。请等待它结束。",
      sign_in_timeout: "十分钟内无人登录。请重试。",
      browser_not_opened: "浏览器未打开。请改为粘贴密钥。",
      kloster_plan_active: "您已有套餐。请先结束，再选择其他套餐。",
      kloster_plan_running: "请先结束套餐，再删除账户。",
      kloster_nothing_paid: "此账户还没有付款记录。",
      kloster_payments_off: "目前还不能付款。",
      kloster_payment_failed: "付款页面未打开。请重试。",
      provider_unreachable:
        "\u65E0\u6CD5\u4E0E\u670D\u52A1\u901A\u4FE1\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\u8FDE\u63A5\u53CA\u5730\u5740\u3002",
      provider_unavailable:
        "\u670D\u52A1\u5F53\u524D\u4E0D\u53EF\u7528\u3002\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
      provider_timeout:
        "\u670D\u52A1\u672A\u53CA\u65F6\u54CD\u5E94\u3002\u8BF7\u6C42\u53EF\u80FD\u5DF2\u5728\u5176\u4E2D\u6267\u884C\u3002",
      provider_endpoint_error:
        "\u670D\u52A1\u4E0D\u77E5\u6653\u6B64\u6A21\u578B\u6216\u5730\u5740\u3002\u8BF7\u68C0\u67E5\u4E24\u8005\u3002",
      provider_redirect_blocked:
        "\u670D\u52A1\u5668\u5C06\u8BF7\u6C42\u53D1\u9001\u81F3\u53E6\u4E00\u5730\u5740\u3002\u8BF7\u4F7F\u7528\u8BE5\u6700\u7EC8\u5730\u5740\u3002",
      provider_not_configured:
        "\u6B64\u6A21\u578B\u5C1A\u672A\u8FDE\u63A5\u3002\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u8FDE\u63A5\u3002",
      provider_response_too_large: "\u56DE\u7B54\u8FC7\u5927\uFF0C\u65E0\u6CD5\u63A5\u53D7\u3002",
      provider_tools_unsupported:
        "\u6B64\u6A21\u578B\u65E0\u6CD5\u5904\u7406\u6587\u4EF6\u3002\u8BF7\u9009\u62E9\u5176\u4ED6\u6A21\u578B\u3002",
      provider_blocked:
        "\u670D\u52A1\u62D2\u7EDD\u8BE5\u8BF7\u6C42\u3002\u8BF7\u6362\u79CD\u65B9\u5F0F\u91CD\u5199\u5E76\u91CD\u8BD5\u3002",
      provider_stream_error:
        "\u670D\u52A1\u4E2D\u65AD\u4E86\u56DE\u7B54\u3002\u8BF7\u91CD\u8BD5\u3002",
      invalid_base_url:
        "\u8FD9\u4E0D\u662F\u5B8C\u6574\u5730\u5740\u3002\u5E94\u7C7B\u4F3C http://localhost:11434/v1\u3002",
      invalid_api_key:
        "\u8FD9\u770B\u8D77\u6765\u4E0D\u50CF\u5BC6\u94A5\u3002\u8BF7\u590D\u5236\u4E00\u904D\u3002",
      insecure_endpoint:
        "\u5BC6\u94A5\u672A\u901A\u8FC7\u975E\u52A0\u5BC6\u8FDE\u63A5\u53D1\u9001\u3002\u8BF7\u4F7F\u7528\u4EE5 https \u5F00\u5934\u7684\u5730\u5740\uFF0C\u6216\u91CD\u65B0\u6DFB\u52A0\u670D\u52A1\u5668\u800C\u4E0D\u5E26\u5BC6\u94A5\u3002",
      vault_error:
        "\u60A8\u7684\u7535\u8111\u5BC6\u7801 vault \u65E0\u6CD5\u4F7F\u7528\u3002\u8BF7\u786E\u4FDD\u5DF2\u89E3\u9501\u3002",
      file_conflict:
        "\u6587\u4EF6\u5DF2\u66F4\u6539\uFF0C\u672A\u8FDB\u884C\u4EFB\u4F55\u5199\u5165\u3002",
      path_changed:
        "\u6587\u4EF6\u5DF2\u66F4\u6539\uFF0C\u672A\u8FDB\u884C\u4EFB\u4F55\u5199\u5165\u3002",
      change_not_pending: "\u6B64\u66F4\u6539\u5DF2\u786E\u5B9A\u3002",
      command_not_pending: "\u6B64\u547D\u4EE4\u5DF2\u786E\u5B9A\u3002",
      file_too_large: "\u6587\u4EF6\u8FC7\u5927\u3002",
      binary_file: "\u8FD9\u4E0D\u662F\u6587\u672C\u6587\u4EF6\u3002",
      file_exists: "\u8BE5\u6587\u4EF6\u5DF2\u5B58\u5728\u3002",
      sensitive_file:
        "\u5305\u542B\u5BC6\u7801\u6216\u5BC6\u94A5\u7684\u6587\u4EF6\uFF08\u5982.env\uFF09\u4E0D\u53EF\u8BBF\u95EE\u3002",
      symlink_not_allowed:
        "\u65E0\u6CD5\u66F4\u6539\u6307\u5411\u5176\u4ED6\u6587\u4EF6\u7684\u94FE\u63A5\u3002",
      path_not_found: "\u672A\u627E\u5230\u8BE5\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002",
      permission_denied:
        "\u60A8\u7684\u7CFB\u7EDF\u4E0D\u5141\u8BB8\u8BBF\u95EE\u8BE5\u6587\u4EF6\u6216\u6587\u4EF6\u5939\u3002",
      path_outside_project:
        "\u6B64\u6587\u4EF6\u4F4D\u4E8E\u9879\u76EE\u76EE\u5F55\u4E4B\u5916\u3002",
      project_exists:
        "\u6B64\u6587\u4EF6\u5939\u5DF2\u5B58\u5728\u4E8E\u60A8\u7684\u9879\u76EE\u4E2D\u3002",
      project_not_found: "\u8BE5\u9879\u76EE\u5DF2\u4E0D\u518D\u5B58\u5728\u4E8E\u6B64\u3002",
      project_root_unavailable:
        "\u65E0\u6CD5\u6253\u5F00\u9879\u76EE\u76EE\u5F55\u3002\u662F\u5426\u88AB\u79FB\u52A8\u6216\u5220\u9664\uFF1F",
      chat_not_found: "\u8BE5\u4EFB\u52A1\u5DF2\u4E0D\u518D\u5B58\u5728\u4E8E\u6B64\u3002",
      approval_declined:
        "\u7CFB\u7EDF\u95EE\u9898\u56DE\u7B54\u4E3A\u5426\uFF0C\u672A\u6267\u884C\u4EFB\u4F55\u64CD\u4F5C\u3002",
      dialog_already_open:
        "\u8BF7\u5148\u56DE\u7B54\u5F00\u653E\u7684\u7CFB\u7EDF\u95EE\u9898\u3002",
      dialog_unavailable:
        "\u7CFB\u7EDF\u95EE\u9898\u672A\u5F97\u5230\u56DE\u7B54\u5373\u88AB\u5173\u95ED\u3002",
      git_unavailable: "Git \u672A\u5728\u6B64\u8BA1\u7B97\u673A\u4E0A\u627E\u5230\u3002",
      git_timeout: "Git \u672A\u80FD\u53CA\u65F6\u54CD\u5E94\u3002",
      not_git_repo:
        "\u9879\u76EE\u76EE\u5F55\u4E0D\u662F Git \u4ED3\u5E93\u7684\u9876\u5C42\u76EE\u5F55\u3002",
      lease_held:
        "\u8BE5\u4EFB\u52A1\u5DF2\u5728\u53E6\u4E00\u4E2A Kloster \u7A97\u53E3\u4E2D\u6253\u5F00\u3002",
      stale_run_version:
        "\u4EFB\u52A1\u5DF2\u66F4\u6539\uFF0C\u8BF7\u518D\u6B21\u67E5\u770B\u5E76\u91CD\u590D\u3002",
      run_terminal: "\u8BE5\u4EFB\u52A1\u5DF2\u7ED3\u675F\u3002",
      run_cancelled: "\u4EFB\u52A1\u5DF2\u88AB\u505C\u6B62\u3002",
      run_interrupted: "\u4EFB\u52A1\u5DF2\u4E2D\u65AD\u3002",
      invalid_agent_action:
        "\u6A21\u578B\u672A\u4EE5 Kloster \u6240\u9700\u683C\u5F0F\u56DE\u7B54\u3002\u8BF7\u91CD\u8BD5\u6216\u9009\u62E9\u5176\u4ED6\u6A21\u578B\u3002",
      non_final_response:
        "\u6A21\u578B\u672A\u4EE5 Kloster \u6240\u9700\u683C\u5F0F\u56DE\u7B54\u3002\u8BF7\u91CD\u8BD5\u6216\u9009\u62E9\u5176\u4ED6\u6A21\u578B\u3002",
      answer_cut_off:
        "\u6A21\u578B\u7684\u56DE\u7B54\u8FC7\u957F\u4E14\u4E0D\u65AD\u622A\u65AD\u3002\u8BF7\u7F29\u5C0F\u4EFB\u52A1\u8303\u56F4\u6216\u9009\u62E9\u5176\u4ED6\u6A21\u578B\u3002",
      model_request_outcome_unknown:
        "\u7B54\u6848\u672A\u5230\u8FBE\u3002\u8BF7\u6C42\u53EF\u80FD\u4ECD\u7531\u670D\u52A1\u5904\u7406\u4E2D\u3002",
      workspace_changed_during_snapshot:
        "\u4EFB\u52A1\u542F\u52A8\u671F\u95F4\u9879\u76EE\u6587\u4EF6\u5DF2\u66F4\u6539\u3002\u8BF7\u91CD\u8BD5\u3002",
      context_budget_exceeded:
        "\u8BE5\u4EFB\u52A1\u5305\u542B\u8FC7\u591A\u6587\u672C\u65E0\u6CD5\u53D1\u9001\u3002\u8BF7\u521B\u5EFA\u65B0\u4EFB\u52A1\u6216\u51CF\u5C11\u6587\u4EF6\u6570\u91CF\u3002",
      run_incompatible:
        "\u672C\u4EFB\u52A1\u5728 Kloster \u7684\u53E6\u4E00\u4E2A\u7248\u672C\u4E2D\u5DF2\u5F00\u59CB\uFF0C\u65E0\u6CD5\u7EE7\u7EED\u3002\u8BF7\u521B\u5EFA\u65B0\u4EFB\u52A1\u3002",
      task_limit_reached:
        "\u4EFB\u52A1\u5DF2\u8FBE\u5230\u6700\u5927\u5141\u8BB8\u5927\u5C0F\u3002\u8BF7\u521B\u5EFA\u65B0\u4EFB\u52A1\u3002",
      step_limit_reached: "\u4EFB\u52A1\u5DF2\u4F7F\u7528\u6240\u6709\u6B65\u9AA4\u3002",
      tool_limit_reached: "\u4EFB\u52A1\u5DF2\u4F7F\u7528\u6240\u6709\u64CD\u4F5C\u3002",
      command_failed: "\u547D\u4EE4\u4EE5\u9519\u8BEF\u7ED3\u675F\u3002",
      command_timed_out: "\u547D\u4EE4\u672A\u5728\u5141\u8BB8\u65F6\u95F4\u5185\u5B8C\u6210\u3002",
      command_spawn_failed:
        "\u547D\u4EE4\u65E0\u6CD5\u542F\u52A8\u3002\u8BF7\u68C0\u67E5\u7A0B\u5E8F\u662F\u5426\u5DF2\u5B89\u88C5\u3002",
      program_not_found:
        "\u8BE5\u7A0B\u5E8F\u672A\u627E\u5230\u4E8E\u60A8\u7684\u8BA1\u7B97\u673A\u4E0A\u3002\u8BF7\u68C0\u67E5\u5176\u540D\u79F0\u3002",
      shell_not_allowed:
        "\u4E0D\u652F\u6301\u8FD0\u884C\u5982 bash \u6216 cmd \u7B49\u58F3\u7C7B\u7A0B\u5E8F\u3002\u8BF7\u63D0\u4F9B\u7A0B\u5E8F\u672C\u8EAB\u3002",
      command_outcome_unknown:
        "\u547D\u4EE4\u53EF\u80FD\u5DF2\u6267\u884C\uFF0C\u4F46\u7ED3\u679C\u672A\u77E5\u3002",
      operation_outcome_unknown:
        "\u4E0D\u77E5\u6587\u4EF6\u662F\u5426\u5DF2\u66F4\u6539\u3002\u8BF7\u68C0\u67E5\u6587\u4EF6\u3002",
      workspace_mutation_busy:
        "\u9879\u76EE\u4E2D\u6B63\u5728\u8FDB\u884C\u5176\u4ED6\u66F4\u6539\u3002\u7B49\u5F85\u5176\u5B8C\u6210\u3002",
      database_locked: "Kloster \u6570\u636E\u5E93\u7E41\u5FD9\u3002\u8BF7\u91CD\u8BD5\u3002",
      update_check_failed:
        "\u65E0\u6CD5\u67E5\u627E\u65B0\u7248\u672C\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\u8FDE\u63A5\u5E76\u91CD\u8BD5\u3002",
      update_download_failed:
        "\u66F4\u65B0\u672A\u4E0B\u8F7D\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\u8FDE\u63A5\u5E76\u91CD\u8BD5\u3002",
      update_not_trusted:
        "\u4E0B\u8F7D\u7684\u7B7E\u540D\u6587\u4EF6\u975E Kloster \u6240\u7B7E\uFF0C\u6545\u672A\u5B89\u88C5\u3002\u60A8\u7684\u7248\u672C\u4ECD\u53EF\u6B63\u5E38\u5DE5\u4F5C\u3002",
      update_install_failed:
        "\u66F4\u65B0\u65E0\u6CD5\u5B89\u88C5\u3002\u60A8\u7684\u7248\u672C\u4ECD\u53EF\u6B63\u5E38\u5DE5\u4F5C\u3002",
      update_busy:
        "\u6A21\u578B\u6B63\u5728\u56DE\u7B54\u6216\u547D\u4EE4\u6B63\u5728\u8FD0\u884C\u3002\u8BF7\u8BA9\u5176\u5B8C\u6210\u6216\u505C\u6B62\u5B83\uFF0C\u7136\u540E\u66F4\u65B0\u3002",
      update_changed:
        "\u5B58\u5728\u66F4\u65B0\u7684\u7248\u672C\u3002\u8BF7\u5728\u66F4\u65B0\u524D\u518D\u6B21\u68C0\u67E5\u3002",
      update_already_running: "\u66F4\u65B0\u5DF2\u5B89\u88C5\u4E2D\u3002",
      update_not_supported: "\u6B64\u7248\u672C\u65E0\u6CD5\u81EA\u52A8\u66F4\u65B0\u3002",
    },
  },
  git: {
    loading: "\u6B63\u5728\u52A0\u8F7D Git...",
    notRepo: "\u6B64\u6587\u4EF6\u5939\u4E0D\u662F Git \u4ED3\u5E93\u3002",
    notRepoDetail: "\u6253\u5F00 Git \u4E3B\u76EE\u5F55\u67E5\u770B\u66F4\u6539\u5185\u5BB9\u3002",
    detached: "\u5F53\u524D\u65E0\u5206\u652F\uFF0C\u4EC5\u6709\u4E00\u4E2A\u63D0\u4EA4\u3002",
    noBranch: "\u5F53\u524D\u65E0\u5206\u652F\u3002",
    ahead: (count: number) => `${count} 领先。`,
    behind: (count: number) => `${count} 落后。`,
    refresh: "\u5237\u65B0 Git\u3002",
    readOnly:
      "Kloster AI Studio \u4EC5\u5728\u6B64\u5904\u8BFB\u53D6 Git \u5185\u5BB9\uFF0C\u4E0D\u4F1A\u8FDB\u884C\u4EFB\u4F55\u66F4\u6539\u3002",
    truncated: "\u5217\u8868\u8FC7\u957F\uFF0C\u90E8\u5206\u663E\u793A\u3002",
    clean: "\u65E0\u66F4\u6539\u3002",
    cleanDetail: "\u6240\u6709\u6587\u4EF6\u4E0E\u6700\u65B0\u63D0\u4EA4\u4E00\u81F4\u3002",
    changes: "\u5DF2\u66F4\u6539\u7684\u6587\u4EF6\u3002",
    renamedFrom: (path: string) => `原为 ${path}。`,
    state: {
      new: "\u65B0\u589E\u3002",
      changed: "\u4FEE\u6539\u3002",
      deleted: "\u5220\u9664\u3002",
      renamed: "\u91CD\u547D\u540D\u3002",
      conflict: "\u51B2\u7A81\u3002",
    },
    untracked:
      "\u6B64\u6587\u4EF6\u4E3A\u65B0\u589E\u5185\u5BB9\u3002Git \u5C06\u5728\u60A8\u6DFB\u52A0\u540E\u663E\u793A\u5176\u66F4\u6539\u3002",
    loadingDiff: "\u6B63\u5728\u52A0\u8F7D\u66F4\u6539...\u3002",
    worktree: "\u5C1A\u672A\u6DFB\u52A0\u3002",
    staged: "\u5DF2\u6DFB\u52A0\uFF0C\u7528\u4E8E\u4E0B\u4E00\u6B21\u63D0\u4EA4",
    diffTruncated: "\u4EC5\u663E\u793A\u524D 512 KiB\u3002",
    noDiff: "\u8BE5\u6587\u4EF6\u65E0\u6587\u672C\u66F4\u6539\u53EF\u663E\u793A\u3002",
  },
  home: {
    happyNewYear: "新年快乐！",
    newTask: (project: string) => `在 ${project} 中创建新任务`,
    waiting: "\u7B49\u5F85\u4E2D",
    recent: "\u6700\u8FD1\u4EFB\u52A1",
    review: "\u5BA1\u67E5",
    reviewTask: (title: string) => `审查 ${title}`,
    reasons: {
      decisions: (count: number) => `${enCount(count, "\u51B3\u5B9A", "\u51B3\u5B9A")} 项待完成`,
      outcomes: (count: number) => `${enCount(count, "\u7ED3\u679C", "\u7ED3\u679C")} 待检查`,
      unfinished: (count: number) =>
        `${enCount(count, "\u5DF2\u6279\u51C6\u6B65\u9AA4", "\u5DF2\u6279\u51C6\u6B65\u9AA4")} 尚未完成`,
      interrupted: (_count: number) => "\u5728\u5B8C\u6210\u4EFB\u52A1\u524D\u505C\u6B62",
      ready: (_count: number) => "\u51C6\u5907\u7EE7\u7EED",
    },
    loadingProject: "\u6B63\u5728\u52A0\u8F7D\u9879\u76EE\u2026",
    projectsFailed: "\u65E0\u6CD5\u52A0\u8F7D\u60A8\u7684\u9879\u76EE",
    previewTitle: "Kloster \u8FD0\u884C\u4E8E\u684C\u9762\u5E94\u7528\u7A0B\u5E8F\u4E2D",
    previewDetail:
      "\u6B64\u4E3A\u6D4F\u89C8\u5668\u9884\u89C8\u754C\u9762\u3002\u9879\u76EE\u3001\u6A21\u578B\u548C\u4EFB\u52A1\u9700\u8981\u684C\u9762\u5E94\u7528\u7A0B\u5E8F\uFF0C\u56E0\u6B64\u6B64\u5904\u65E0\u6CD5\u8BFB\u53D6\u6587\u4EF6\u6216\u53D1\u9001\u4EFB\u52A1\u3002",
    setup: {
      title: "\u4E3A\u4EE3\u7801\u8BBE\u7F6E Kloster",
      steps: "\u8BBE\u7F6E\u6B65\u9AA4",
      skip: "\u7A0D\u540E\u8DF3\u8FC7",
      done: "\u5B8C\u6210",
      chooseFolder: "\u9009\u62E9\u9879\u76EE\u6587\u4EF6\u5939",
      chooseFolderDetail:
        "Kloster AI Studio \u4EC5\u5728\u60A8\u9009\u62E9\u7684\u6587\u4EF6\u5939\u5185\u8FD0\u884C\u3002",
      chooseFolderAction: "\u9009\u62E9\u6587\u4EF6\u5939",
      folderChosen: "\u5DF2\u9009\u62E9\u9879\u76EE\u6587\u4EF6\u5939",
      changeFolder: "\u66F4\u6539",
      firstTask: "\u8F93\u5165\u7B2C\u4E00\u4E2A\u4EFB\u52A1",
      firstTaskDetail:
        "\u60A8\u4F1A\u5148\u770B\u5230\u6240\u6709\u66F4\u6539\u3002\u6587\u4EF6\u4E0D\u4F1A\u5728\u60A8\u7684\u6279\u51C6\u524D\u88AB\u4FEE\u6539\u3002",
    },
  },
  kloster: {
    freeGroup: "可用免费额度",
    connectDetail: "用邮箱登录 Kloster，或使用自己的密钥。",
    note: "无需密钥。输入邮箱，我们会发送验证码。",
    email: "电子邮箱",
    enterEmail: "请输入邮箱。",
    getCode: "获取验证码",
    codeSent: (email) => `验证码已发送至 ${email}。如未收到，请检查垃圾邮件。`,
    code: "邮件中的验证码",
    enterCode: "请输入验证码。",
    signIn: "登录",
    otherEmail: "换一个邮箱",
    privacy:
      "您的任务和模型读取的文件会经由 Kloster 服务器发送给运行模型的公司。服务器不保存这些文本，只保存您的邮箱和花费。",
    signInAgain: "重新登录",
    signedIn: "已登录",
    signedOut: "您已退出 Kloster。",
    signOutConfirm: "要在这台电脑上退出 Kloster 吗？余额会保留在您的账户中。",
    deleteAccount: "删除账户",
    deleteDetail:
      "您在服务器上的 Kloster 账户将被永久删除。这台电脑上的对话会保留。如果在 30 天内重新注册，将没有免费余额。",
    deleteLoses: (left) => `您将失去 ${left}。如需退款，请在删除账户之前提出。`,
    deletePlanFirst: "请先结束套餐，以免继续扣款。之后即可删除账户。",
    deleteConfirm: (email) => `请输入 ${email} 以确认`,
    deleteForever: "永久删除",
    deleted: "您的 Kloster 账户已删除。",
    paidLeft: (sum) => `付费 ${sum}`,
    freeLeft: (sum) => `免费 ${sum}`,
    credits: (_count, shown) => `${shown} 积分`,
    left: (sum) => `剩余 ${sum}`,
    taskPrice: (sum) => `每个任务 ≈ ${sum}`,
    taskPriceName: "每个任务的价格，约",
    priceNote: "价格按普通任务计算。较长的任务更贵。",
    mayNotSuffice: "可能不够完成一个任务。",
    showPlans: "套餐和积分",
    hidePlans: "收起套餐",
    managePlan: "管理套餐和收据",
    buy: "购买",
    buyName: (name) => `购买：${name}`,
    monthly: (sum) => `每月 ${sum}`,
    planGives: (sum) => `每月 ${sum} 用于模型。剩余额度可再用一个月。`,
    packGives: "一次付费，永久有效。",
    planRenews: (name, date) => `${name} 套餐。下次付款：${date}。`,
    planEnds: (name, date) => `${name} 套餐。将于 ${date} 结束，不再续订。`,
    planUnpaid: (name) => `${name} 套餐：上次付款未成功。请检查您的银行卡。`,
    changePlan: "如需更换套餐，请先结束当前套餐。已付费的余额会保留。",
    payNote: "在浏览器中的 Dodo Payments 页面付款。对方会获得您的邮箱。价格可能另加税费。",
    payInBrowser: "请在浏览器中完成付款。积分大约一分钟后显示在这里。",
    paid: "已收到付款。积分已到账。",
  },
  models: {
    connectTitle: "\u8FDE\u63A5\u6A21\u578B",
    connectedTitle: "\u6A21\u578B\u5DF2\u8FDE\u63A5",
    connectDetail:
      "您需要模型公司的密钥，并直接向该公司付费。Ollama 中的模型在您的电脑上免费运行。",
    whichModel: "\u9009\u62E9\u54EA\u4E2A\u6A21\u578B",
    providers: {
      openai: { name: "OpenAI", choice: "ChatGPT", maker: "OpenAI" },
      anthropic: { name: "Anthropic", choice: "Claude", maker: "Anthropic" },
      google: { name: "Google Gemini", choice: "Gemini", maker: "Google" },
      kloster: { name: "Kloster", choice: "Kloster", maker: "无需密钥" },
      openrouter: { name: "OpenRouter", choice: "OpenRouter", maker: "多种模型" },
      ollama: { name: "Ollama", choice: "Ollama", maker: "在这台电脑上" },
      "openai-compatible": {
        name: "\u60A8\u7684\u670D\u52A1\u5668",
        choice: "\u5176\u4ED6",
        maker: "DeepSeek, Grok, Kimi…",
      },
    },
    details: {
      openai: "OpenAI \u7684\u6A21\u578B\uFF0CChatGPT \u7684\u521B\u9020\u8005\u3002",
      anthropic: "Anthropic \u7684 Claude \u6A21\u578B\u3002",
      google: "Google \u7684 Gemini \u6A21\u578B\u3002",
      kloster: "无需自己的密钥即可使用多家公司的模型。其中一些免费。",
      openrouter: "用一个密钥使用多家公司的模型。其中一些是免费的。",
      ollama: "在这台电脑上运行的模型：免费，无需密钥。",
      "openai-compatible":
        "\u4EFB\u4F55\u50CF OpenAI \u90A3\u6837\u7684\u670D\u52A1\u5668\uFF0C\u5305\u62EC\u8FD0\u884C\u5728\u8BA1\u7B97\u673A\u4E0A\u7684\u7A0B\u5E8F\u3002",
    },
    key: (name: string) => `${name} 密钥`,
    keyPlaceholder: "\u5728\u6B64\u7C98\u8D34\u5BC6\u94A5",
    newKeyPlaceholder:
      "\u7C98\u8D34\u65B0\u5BC6\u94A5\u4EE5\u66FF\u6362\u5DF2\u4FDD\u5B58\u7684\u5BC6\u94A5",
    address: "\u670D\u52A1\u5668\u5730\u5740",
    connect: "\u8FDE\u63A5",
    connecting: "\u6B63\u5728\u68C0\u67E5...",
    keyNote: (name: string) => `该密钥保存在您的计算机密码 vault 中，仅向 ${name} 发送。`,
    serverKeyNote:
      "\u8BE5\u5BC6\u94A5\u4FDD\u5B58\u5728\u60A8\u7684\u8BA1\u7B97\u673A\u5BC6\u7801 vault \u4E2D\uFF0C\u4EC5\u5411\u6B64\u5730\u5740\u53D1\u9001\u3002",
    savedKeyNote:
      "\u5DF2\u4FDD\u5B58\u7684\u5BC6\u94A5\u4E0D\u4F1A\u663E\u793A\u3002\u8BF7\u7C98\u8D34\u65B0\u5BC6\u94A5\u4EE5\u66FF\u6362\u5B83\u3002",
    whereKey: "\u6211\u4ECE\u54EA\u91CC\u83B7\u53D6\u5BC6\u94A5\uFF1F",
    keyPage:
      "\u5728\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00\u6B64\u9875\u9762\uFF0C\u767B\u5F55\uFF0C\u521B\u5EFA\u5BC6\u94A5\u5E76\u590D\u5236\uFF1A",
    keyPayment:
      "\u516C\u53F8\u53EF\u80FD\u8981\u6C42\u60A8\u5148\u6DFB\u52A0\u652F\u4ED8\u65B9\u5F0F\u3002",
    whereServerKey: "请询问管理服务器的人。LM Studio 会在设置中显示地址，通常不需要密钥。",
    ollamaNote: "Ollama 是一个免费程序，可在您自己的电脑上运行模型。您写给它们的内容留在本机。",
    ollamaConnect: "查找我的模型",
    ollamaWhere: "还没有 Ollama？在浏览器中打开此页面，安装程序，并下载一个能使用工具的模型：",
    ollamaSlow: "这些模型比大型模型弱，一项任务可能需要几分钟。",
    ollamaState: "使用中",
    ollamaDisconnectConfirm: "停止使用 Ollama？它的模型会保留在您的电脑上。",
    ollamaDisconnected: "Ollama 已断开。",
    signIn: "使用 OpenRouter 登录",
    signInNote: "浏览器将会打开。在那里允许访问，密钥会自动保存。",
    signInWaiting: "请在浏览器中完成登录…",
    orPasteKey: "或粘贴密钥：",
    service: "服务",
    ownAddress: "您自己的地址",
    enterKey: "\u8BF7\u5148\u7C98\u8D34\u5BC6\u94A5\u3002",
    enterAddress: "\u8BF7\u5148\u8F93\u5165\u670D\u52A1\u5668\u5730\u5740\u3002",
    keyRemoved:
      "\u5DF2\u4FDD\u5B58\u7684\u5BC6\u94A5\u5DF2\u88AB\u5220\u9664\uFF0C\u56E0\u4E3A\u5B83\u5C5E\u4E8E\u4E4B\u524D\u7684\u670D\u52A1\u5668\u3002\u5982\u679C\u9700\u8981\u4F7F\u7528\u6B64\u5BC6\u94A5\uFF0C\u8BF7\u8F93\u5165\u65B0\u5BC6\u94A5\u3002",
    connected: (count: number) =>
      `已连接。${enCount(count, "\u6A21\u578B", "\u6A21\u578B\u5217\u8868")} 可用。`,
    freeModels: "免费",
    otherModels: "其他",
    pickModel: "\u6A21\u578B",
    pickModelNone: "\u9009\u62E9\u6A21\u578B",
    pickModelNote: "\u53EF\u4EE5\u968F\u65F6\u66F4\u6539\u5B83\u3002",
    useModel: "\u4F7F\u7528\u6B64\u6A21\u578B",
    anotherKey: "\u4F7F\u7528\u5176\u4ED6\u5BC6\u94A5",
    loading: "\u6B63\u5728\u52A0\u8F7D\u6A21\u578B...",
    keySaved: "\u5BC6\u94A5\u5DF2\u4FDD\u5B58",
    addressSaved: "\u5730\u5740\u5DF2\u4FDD\u5B58",
    notConnected: "\u672A\u8FDE\u63A5",
    checkingVault: "\u6B63\u5728\u68C0\u67E5\u60A8\u7684\u4FDD\u5B58\u5BC6\u94A5...",
    needsApp:
      "\u684C\u9762\u5E94\u7528\u901A\u8FC7\u5BC6\u7801\u7BA1\u7406\u5668\u5728\u672C\u5730\u5B58\u50A8\u5BC6\u94A5\u3002",
    changeKey: "\u66F4\u6539",
    disconnect: "\u65AD\u5F00\u8FDE\u63A5",
    disconnectName: (name: string) => `断开 ${name} 的连接？`,
    disconnectConfirm: (name: string) =>
      `要删除服务器 ${name} 的保存密钥吗？该账户及其计费信息将保持不变。`,
    disconnectServerConfirm:
      "\u8981\u5220\u9664\u6B64\u670D\u52A1\u5668\u7684\u4FDD\u5B58\u5730\u5740\u548C\u5BC6\u94A5\u5417\uFF1F",
    disconnected:
      "\u5BC6\u94A5\u5DF2\u4ECE\u60A8\u7684\u672C\u5730\u5BC6\u7801\u7BA1\u7406\u5668\u4E2D\u79FB\u9664\u3002",
    showModels: "\u6A21\u578B",
    hideModels: "\u9690\u85CF\u6A21\u578B",
    modelCount: (count: number) => enCount(count, "\u6A21\u578B", "\u6A21\u578B\u5217\u8868"),
    updated: (when: string) => `已更新 ${when}`,
    refresh: "\u5237\u65B0\u5217\u8868",
    noModels:
      "\u670D\u52A1\u672A\u8FD4\u56DE\u4EFB\u4F55\u6A21\u578B\u3002\u8BF7\u5237\u65B0\u5217\u8868\u6216\u68C0\u67E5\u5730\u5740\u3002",
    testModel: "\u6D4B\u8BD5\u6A21\u578B",
    runTest: "\u53D1\u9001\u6D4B\u8BD5\u95EE\u9898",
    testing: "\u7B49\u5F85\u56DE\u7B54...",
    testNote:
      "\u6B64\u64CD\u4F5C\u5411\u6240\u9009\u6A21\u578B\u53D1\u9001\u4E00\u4E2A\u771F\u5B9E\u8BF7\u6C42\u3002\u8D39\u7528\u53EF\u80FD\u5F88\u4F4E\u3002",
    testNoText: "\u6A21\u578B\u672A\u8FD4\u56DE\u6587\u672C\u3002",
  },
  panel: {
    label: "\u4FA7\u8FB9\u680F",
    tabsLabel: "\u4FA7\u8FB9\u680F\u533A\u57DF",
    tabs: {
      context: "\u9879\u76EE",
      changes: "\u66F4\u6539",
      commands: "\u547D\u4EE4",
      workflow: "\u4EFB\u52A1",
      git: "Git",
    },
    accessNote: "Kloster \u4EC5\u80FD\u8BFB\u53D6\u6B64\u6587\u4EF6\u5939\u3002",
    browseFiles: "\u6D4F\u89C8\u6587\u4EF6",
    noProject: "\u672A\u6253\u5F00\u9879\u76EE",
    noProjectDetail:
      "\u8BF7\u9009\u62E9\u4E00\u4E2A\u6587\u4EF6\u5939\uFF0C\u4EE5\u4FBF Kloster \u80FD\u591F\u8BFB\u53D6\u60A8\u7684\u9879\u76EE\u3002",
    openProjects: "\u524D\u5F80\u9879\u76EE",
    mode: "\u5DE5\u4F5C\u65B9\u5F0F",
    excluded: "\u6A21\u578B\u65E0\u6CD5\u770B\u5230\u7684\u5185\u5BB9",
    excludedDetail:
      "Kloster \u4F1A\u5C06\u8FD9\u4E9B\u6587\u4EF6\u548C\u6587\u4EF6\u5939\u6392\u9664\u5728\u53D1\u9001\u7ED9\u6A21\u578B\u7684\u4E4B\u5916\u3002",
    openProjectTitle: "\u6253\u5F00\u9879\u76EE",
    openForChanges:
      "\u9009\u62E9\u4E00\u4E2A\u9879\u76EE\u4EE5\u67E5\u770B\u5176\u5EFA\u8BAE\u7684\u66F4\u6539\u3002",
    openForCommands:
      "\u9009\u62E9\u4E00\u4E2A\u9879\u76EE\u4EE5\u67E5\u770B\u5176\u547D\u4EE4\u3002",
    openForGit:
      "\u9009\u62E9 Git \u4ED3\u5E93\u7684\u4E3B\u6587\u4EF6\u5939\u4EE5\u67E5\u770B\u66F4\u6539\u5185\u5BB9\u3002",
    loadingChanges: "\u6B63\u5728\u52A0\u8F7D\u66F4\u6539...",
    noChanges: "\u65E0\u5F85\u5BA1\u67E5\u5185\u5BB9",
    noChangesDetail:
      "Kloster \u5EFA\u8BAE\u7684\u66F4\u6539\u5C06\u663E\u793A\u5728\u6B64\u5904\u3002\u672A\u7ECF\u60A8\u7684\u6279\u51C6\uFF0C\u4E0D\u4F1A\u8FDB\u884C\u4EFB\u4F55\u5199\u5165\u64CD\u4F5C\u3002",
    pendingChanges: (count: number) =>
      `${enCount(count, "\u66F4\u6539", "\u66F4\u6539\u9879")} 等待中`,
    acceptAll: "\u5168\u90E8\u63A5\u53D7",
    changeList: "\u5EFA\u8BAE\u7684\u66F4\u6539",
    review: {
      label: "\u4EFB\u52A1\u9700\u8981\u60A8\u7684\u53C2\u4E0E",
      interrupted: "\u4EFB\u52A1\u5DF2\u4E2D\u65AD",
      approval: "\u4EFB\u52A1\u7B49\u5F85\u60A8\u7684\u51B3\u5B9A",
      results: "\u4EFB\u52A1\u5DF2\u6682\u505C",
      unknown: "\u7ED3\u679C\u672A\u77E5",
      other: "\u9700\u8981\u67E5\u770B\u7684\u4EFB\u52A1",
      approvals: (count: number) => `${enCount(count, "\u51B3\u5B9A", "\u51B3\u5B9A")} 等待中`,
      operations: (count: number) =>
        `${enCount(count, "\u5DF2\u6279\u51C6\u64CD\u4F5C", "\u5DF2\u6279\u51C6\u7684\u64CD\u4F5C")} 尚未完成`,
      unknownCount: (count: number) => `${enCount(count, "\u7ED3\u679C", "\u7ED3\u679C")} 未知`,
      open: "\u6253\u5F00\u4EFB\u52A1",
    },
    diff: {
      preview: (path: string) => `更改预览：${path}`,
      kinds: { create: "\u65B0\u5EFA\u6587\u4EF6\u3002", delete: "\u5220\u9664\u6587\u4EF6\u3002" },
      badges: {
        create: "\u65B0\u589E\u3002",
        modify: "\u4FEE\u6539\u3002",
        delete: "\u5220\u9664\u3002",
      },
      noDifference: "\u6587\u672C\u5185\u5BB9\u76F8\u540C\u3002",
      showUnchanged: (count: string) => `显示 ${count} 行未变`,
      truncated: "\u4EC5\u663E\u793A\u524D 1,500 \u884C\u3002",
      accept: "\u63A5\u53D7\u66F4\u6539",
      deleteFile: "\u5220\u9664\u6587\u4EF6",
      reject: "\u62D2\u7EDD",
      patch: "\u66F4\u6539",
      before: "\u4E4B\u524D",
      after: "\u4E4B\u540E",
      noPreview: "\u6B64\u66F4\u6539\u65E0\u9884\u89C8\u3002",
    },
  },
  projects: {
    title: "\u9879\u76EE",
    intro:
      "\u9879\u76EE\u662F\u60A8\u5728\u8BA1\u7B97\u673A\u4E0A\u7684\u6587\u4EF6\u5939\u3002Kloster AI Studio \u4EC5\u8BFB\u53D6\u60A8\u5728\u6B64\u5904\u9009\u62E9\u7684\u6587\u4EF6\u5939\u3002",
    openFolder: "\u6253\u5F00\u6587\u4EF6\u5939",
    opening: "\u6B63\u5728\u6253\u5F00\u2026",
    loading: "\u52A0\u8F7D\u9879\u76EE\u2026",
    emptyTitle: "\u6682\u65E0\u9879\u76EE",
    emptyDetail:
      "\u6253\u5F00\u60A8\u60F3\u8981\u5DE5\u4F5C\u7684\u6587\u4EF6\u5939\u3002\u60A8\u7684\u6587\u4EF6\u5C06\u4FDD\u6301\u539F\u4F4D\uFF0C\u76F4\u5230\u60A8\u6279\u51C6\u66F4\u6539\u3002",
    previewTitle: "Kloster AI Studio \u5728\u684C\u9762\u5E94\u7528\u4E2D\u6253\u5F00\u9879\u76EE",
    previewDetail:
      "\u6D4F\u89C8\u5668\u9884\u89C8\u65E0\u6CD5\u8BBF\u95EE\u8BA1\u7B97\u673A\u4E0A\u7684\u6587\u4EF6\u5939\u3002",
    list: "\u60A8\u7684\u9879\u76EE",
    lastOpened: (time: string) => `已打开 ${time}`,
    notOpened: "\u5C1A\u672A\u6253\u5F00",
    rename: (name: string) => `重命名项目 ${name}`,
    renameShort: "\u91CD\u547D\u540D",
    newName: (name: string) => `${name}的新名称`,
    remove: (name: string) => `删除项目 ${name}`,
    removeShort: "\u4ECE\u5217\u8868\u4E2D\u79FB\u9664",
    removeQuestion:
      "\u786E\u5B9A\u8981\u5C06\u4ECE Kloster \u9879\u76EE\u4E2D\u79FB\u9664\u5417\uFF1F\u6587\u4EF6\u4ECD\u4FDD\u7559\u5728\u60A8\u7684\u8BA1\u7B97\u673A\u4E0A\uFF0C\u4F46\u8BE5\u9879\u76EE\u7684\u6240\u6709\u4EFB\u52A1\u5C06\u88AB\u5220\u9664\u3002",
    removeAction: "\u5220\u9664\u9879\u76EE",
    removeBusy:
      "Kloster \u6B63\u5728\u6B64\u9879\u76EE\u4E2D\u5DE5\u4F5C\u3002\u8BF7\u5148\u505C\u6B62\u4EFB\u52A1\uFF0C\u7136\u540E\u624D\u80FD\u5220\u9664\u9879\u76EE\u3002",
    footer: "Kloster \u4E0D\u4F1A\u5220\u9664\u9879\u76EE\u7684\u6587\u4EF6\u5939\u3002",
    files: "\u6587\u4EF6",
    fileTree: "\u9879\u76EE\u6587\u4EF6",
    readOnly: "\u4EC5\u67E5\u770B",
    loadingFiles: "\u6B63\u5728\u52A0\u8F7D\u6587\u4EF6\u2026",
    loadingFolder: "\u6B63\u5728\u52A0\u8F7D...",
    emptyFolder: "\u7A7A\u6587\u4EF6\u5939",
    noFiles: "\u6CA1\u6709\u663E\u793A\u4EFB\u4F55\u6587\u4EF6\u3002",
    listLimit:
      "\u6587\u4EF6\u5939\u8FC7\u5927\uFF0C\u56E0\u6B64\u53EA\u5217\u51FA\u4E86\u90E8\u5206\u5185\u5BB9\u3002",
    link: "\u94FE\u63A5",
    pickFile: "\u9009\u62E9\u6587\u4EF6",
    pickFileDetail:
      "\u6B64\u5904\u663E\u793A\u5176\u6587\u672C\u5185\u5BB9\u3002\u6587\u4EF6\u4E2D\u6CA1\u6709\u4EFB\u4F55\u66F4\u6539\u3002",
    openingFile: "\u6B63\u5728\u6253\u5F00\u6587\u4EF6\u2026",
    partShown: "\u4EC5\u663E\u793A\u90E8\u5206",
    binary: "\u8FD9\u4E0D\u662F\u4E00\u4E2A\u6587\u672C\u6587\u4EF6",
    binaryDetail: "Kloster \u5728\u6B64\u5904\u4EC5\u663E\u793A\u6587\u672C\u6587\u4EF6\u3002",
  },
  report: {
    title: "\u62A5\u544A\u95EE\u9898",
    detail:
      "Kloster \u4F1A\u8BB0\u5F55\u672C\u7535\u8111\u4E0A\u51FA\u73B0\u7684\u95EE\u9898\uFF0C\u4F46\u4E0D\u4F1A\u53D1\u9001\u7ED9\u4EFB\u4F55\u4EBA\u3002\u5982\u9700\u5E2E\u52A9\uFF0C\u8BF7\u590D\u5236\u62A5\u544A\u5E76\u81EA\u884C\u53D1\u9001\u3002\u5176\u4E2D\u4E0D\u5305\u542B\u4EE3\u7801\u3001\u5BC6\u94A5\u6216\u60A8\u7684\u4EFB\u4F55\u4EFB\u52A1\u4FE1\u606F\u3002",
    whatHappened: "\u53D1\u751F\u4E86\u4EC0\u4E48\uFF1F",
    whatHappenedHint:
      "\u60A8\u505A\u4E86\u4EC0\u4E48\uFF0C\u9884\u671F\u7ED3\u679C\u662F\u4EC0\u4E48\uFF1F\u8BF7\u52FF\u5305\u542B\u5BC6\u94A5\u548C\u5BC6\u7801\u3002",
    contents:
      "\u8FD9\u6BB5\u5185\u5BB9\u4F1A\u8FDE\u540C\u60A8\u7684\u8BF4\u660E\u4E00\u8D77\u590D\u5236",
    loading: "\u6B63\u5728\u8BFB\u53D6\u5217\u8868\u2026",
    copy: "\u590D\u5236\u62A5\u544A",
    copied:
      "\u5DF2\u590D\u5236\u3002\u8BF7\u7C98\u8D34\u5230\u53D1\u9001\u81F3\u4EE5\u4E0B\u5730\u5740\u7684\u90AE\u4EF6\u4E2D\uFF1A",
    public:
      "\u60A8\u5728\u6B64\u5904\u53D1\u5E03\u7684\u5185\u5BB9\u4EFB\u4F55\u4EBA\u90FD\u80FD\u770B\u5230\u3002",
    copyFailed:
      "\u590D\u5236\u5931\u8D25\u3002\u8BF7\u9009\u62E9\u4E0A\u65B9\u6587\u672C\u5E76\u624B\u52A8\u590D\u5236\u3002",
    clear: "\u6E05\u7A7A\u5217\u8868",
    cleared: "\u5217\u8868\u5DF2\u6E05\u7A7A\u3002",
    contact: "\u62A5\u544A\u95EE\u9898\u8BF7\u5199\u4FE1\u81F3",
    emailAction: "\u5199\u90AE\u4EF6",
  },
  run: {
    progress: "\u4EFB\u52A1\u8FDB\u5EA6",
    headline: {
      starting: "\u5F00\u59CB",
      planning: "\u89C4\u5212",
      waitingForModel: "\u7B49\u5F85\u6A21\u578B",
      usingTools: "\u6B63\u5728\u4F60\u7684\u9879\u76EE\u4E2D\u5DE5\u4F5C",
      continuing: "\u7EE7\u7EED",
      needsDecision: "\u7B49\u5F85\u4F60\u7684\u51B3\u5B9A",
      carryingOut: "\u6267\u884C\u4F60\u6279\u51C6\u7684\u5185\u5BB9",
      approvedNotDone: "\u5DF2\u6279\u51C6\uFF0C\u5C1A\u672A\u5B8C\u6210",
      outcomeUnknown: "\u6709\u4E00\u9879\u7ED3\u679C\u672A\u77E5\u3002\u8BF7\u68C0\u67E5\u3002",
      paused: "\u6682\u505C",
      ready: "\u4E00\u5207\u5DF2\u51B3\u5B9A\u3002\u51C6\u5907\u7EE7\u7EED",
      atLimit: "\u5728\u5141\u8BB8\u7684\u6B65\u9AA4\u6570\u540E\u505C\u6B62",
      stoppedEarly: "\u5728\u5B8C\u6210\u4EFB\u52A1\u524D\u505C\u6B62",
      cancelled: "\u4EFB\u52A1\u7EC8\u6B62",
      failed: "\u4EFB\u52A1\u5931\u8D25",
      completed: "\u4EFB\u52A1\u5B8C\u6210",
    },
    stepsDone: (count: number) => `${enCount(count, "\u6B65\u9AA4", "\u6B65\u6570")} 完成`,
    stepsLeft: (count: number) => `${count} 更多可能`,
    stepsLabel: "\u5F53\u524D\u5DF2\u5B8C\u6210\u7684\u6B65\u6570",
    steps: {
      read: (count: number) => `读取 ${enCount(count, "\u6587\u4EF6", "\u6587\u4EF6")}`,
      looked: (count: number) =>
        `检查了 ${enCount(count, "\u6587\u4EF6\u5939", "\u6587\u4EF6\u5939")} 个文件`,
      searched: (count: number) => `搜索了 ${enCount(count, "\u65F6\u95F4", "\u6B21\u6570")}`,
      project: "\u5DF2\u68C0\u67E5\u9879\u76EE\u8BE6\u60C5",
    },
    details: "\u8BE6\u7EC6\u4FE1\u606F",
    stopTask: "\u505C\u6B62\u4EFB\u52A1",
    stopping: "\u6B63\u5728\u505C\u6B62\u4EFB\u52A1\u2026",
    alreadyCompleted: "\u8BE5\u4EFB\u52A1\u5DF2\u5B8C\u6210\u3002",
    alreadyFailed: "\u8BE5\u4EFB\u52A1\u5931\u8D25\u3002",
    stopUnconfirmed:
      "\u4EFB\u52A1\u672A\u786E\u8BA4\u5DF2\u505C\u6B62\uFF0C\u4ECD\u4E3A\u6253\u5F00\u72B6\u6001\u3002",
    continue: "\u7EE7\u7EED",
    limitSteps: (count: number) => enCount(count, "\u6B65\u9AA4", "\u6B65\u6570"),
    limitActions: (count: number) => enCount(count, "\u64CD\u4F5C", "\u64CD\u4F5C"),
    continueAtLimit: (used: string, steps: number, actions: number) =>
      `该任务使用了 ${used}。继续允许最多 ${steps} 步和 ${actions} 个操作。`,
    continueInterrupted:
      "Kloster AI Studio \u4ECE\u4E0A\u6B21\u4FDD\u5B58\u7684\u6B65\u9AA4\u7EE7\u7EED\u3002\u4E22\u5931\u7684\u8BF7\u6C42\u4E0D\u4F1A\u5355\u72EC\u53D1\u9001\u3002",
    continueReady: " Kloster AI Studio \u7EE7\u7EED\u663E\u793A\u4E0A\u8FF0\u7ED3\u679C\u3002",
    changesAndCommands: "\u66F4\u6539\u4E0E\u547D\u4EE4",
    reviewChange: "\u5BA1\u67E5\u66F4\u6539",
    reviewCommand: "\u5BA1\u67E5\u547D\u4EE4",
    state: {
      needsDecision: "\u9700\u8981\u60A8\u7684\u51B3\u5B9A",
      approvedNotApplied: "\u5DF2\u6279\u51C6\uFF0C\u672A\u6267\u884C",
      applying: "\u6B63\u5728\u64B0\u5199...",
      outcomeUnknown: "\u7ED3\u679C\u672A\u77E5",
      applied: "\u5DF2\u5199\u5165",
      failed: "\u5931\u8D25",
      rejected: "\u5DF2\u62D2\u7EDD",
      cancelled: "\u5DF2\u53D6\u6D88",
      approvedNotRun: "\u5DF2\u6279\u51C6\uFF0C\u672A\u8FD0\u884C",
      running: "\u6B63\u5728\u8FD0\u884C\u2026",
      finished: "\u5DF2\u5B8C\u6210",
      timedOut: "\u65F6\u95F4\u8017\u5C3D",
      recordedByYou: "\u7ED3\u679C\u7531\u60A8\u8BB0\u5F55",
    },
    exitCode: (code: number) => `代码 ${code}`,
    linesChanged: (added: number, removed: number) =>
      `${enCount(added, "\u884C", "\u884C")} 添加，${removed} 删除`,
    approve: {
      create: "\u6279\u51C6\u65B0\u6587\u4EF6",
      modify: "\u6279\u51C6\u66F4\u6539",
      delete: "\u6279\u51C6\u5220\u9664",
    },
    apply: {
      create: "\u521B\u5EFA\u6587\u4EF6",
      modify: "\u5199\u5165\u6587\u4EF6",
      delete: "\u5220\u9664\u6587\u4EF6",
    },
    reject: "\u62D2\u7EDD",
    doNotApply: "\u4E0D\u8981\u5199\u5165",
    checkFile: "\u68C0\u67E5\u6587\u4EF6",
    loadingChange: "\u6B63\u5728\u52A0\u8F7D\u66F4\u6539...\u3002",
    filePending:
      "\u6587\u4EF6\u672A\u66F4\u6539\u3002\u8BF7\u5148\u6279\u51C6\uFF0C\u7136\u540E\u624D\u4F1A\u5199\u5165\u3002",
    fileApproved: "\u5DF2\u6279\u51C6\u3002\u6587\u4EF6\u5C1A\u672A\u66F4\u6539\u3002",
    fileUnknown:
      "\u6587\u4EF6\u53EF\u80FD\u5DF2\u66F4\u6539\uFF0C\u4E5F\u53EF\u80FD\u6CA1\u6709\u66F4\u6539\u3002\u7EE7\u7EED\u524D\u8BF7\u68C0\u67E5\u3002",
    reason: (text: string) => `原因：${text}`,
    folder: (path: string) => (path === "." ? "\u9879\u76EE\u6587\u4EF6\u5939" : `文件夹 ${path}`),
    risk: { low: "\u4F4E\u98CE\u9669", medium: "\u4E2D\u98CE\u9669", high: "\u9AD8\u98CE\u9669" },
    stopsAfter: (seconds: number) => `在 ${seconds} 秒后停止`,
    commandReach:
      "\u547D\u4EE4\u53EF\u8BBF\u95EE\u9879\u76EE\u5916\u7684\u6587\u4EF6\u548C\u7F51\u7EDC\u3002",
    commandAsks:
      "\u6279\u51C6\u540E\u4F1A\u6253\u5F00\u7CFB\u7EDF\u786E\u8BA4\u7A97\u53E3\uFF1B\u5728\u60A8\u6309\u4E0B\u201C\u8FD0\u884C\u547D\u4EE4\u201D\u4E4B\u524D\u4E0D\u4F1A\u6267\u884C\u4EFB\u4F55\u64CD\u4F5C\u3002",
    approveCommand: "\u6279\u51C6\u547D\u4EE4",
    runCommand: "\u8FD0\u884C\u547D\u4EE4",
    doNotRun: "\u4E0D\u8FD0\u884C",
    commandApproved: "\u5DF2\u6279\u51C6\u3002\u547D\u4EE4\u5C1A\u672A\u8FD0\u884C\u3002",
    stopCommand: "\u505C\u6B62\u547D\u4EE4",
    stopNote:
      "\u53EA\u6709\u5F53\u547D\u4EE4\u771F\u6B63\u7ED3\u675F\u65F6\uFF0C\u624D\u5C06\u5176\u8BA1\u4E3A\u5DF2\u505C\u6B62\u3002",
    commandUnknown:
      "\u547D\u4EE4\u53EF\u80FD\u5DF2\u8FD0\u884C\u3002\u8BF7\u5728\u7EE7\u7EED\u524D\u8BB0\u5F55\u53D1\u751F\u4E86\u4EC0\u4E48\u3002",
    recordOutcome: "\u8BB0\u5F55\u53D1\u751F\u4E86\u4EC0\u4E48",
    seeOutput: "\u67E5\u770B\u8F93\u51FA",
    showFinished: (count: number) => `显示 ${count} 完成更改和命令`,
    notices: {
      fileApproved:
        "\u5DF2\u6279\u51C6\u3002\u6587\u4EF6\u5C1A\u672A\u66F4\u6539\u3002\u4E0B\u4E00\u6B65\u5C06\u5199\u5165\u6587\u4EF6\u3002",
      fileRejected: "\u5DF2\u62D2\u7EDD\u3002\u6587\u4EF6\u4E0D\u4F1A\u66F4\u6539\u3002",
      fileCancelled: "\u53D6\u6D88\u3002\u6587\u4EF6\u4E0D\u4F1A\u66F4\u6539\u3002",
      fileApplied: "\u5DF2\u5199\u5165\u6587\u4EF6\u3002",
      fileNotApplied: "\u6587\u4EF6\u4E2D\u672A\u53D1\u751F\u4EFB\u4F55\u66F4\u6539\u3002",
      fileUnknown:
        "\u7ED3\u679C\u672A\u77E5\u3002\u6587\u4EF6\u53EF\u80FD\u5DF2\u66F4\u6539\u3002\u91CD\u8BD5\u524D\u8BF7\u5148\u68C0\u67E5\u3002",
      fileFailed: "\u65E0\u6CD5\u6267\u884C\u66F4\u6539\u3002",
      stopRequested: "\u5DF2\u505C\u6B62\u3002",
      commandApproved: "\u5DF2\u6279\u51C6\u3002\u547D\u4EE4\u5C1A\u672A\u8FD0\u884C\u3002",
      commandRejected: "\u5DF2\u62D2\u7EDD\u3002\u547D\u4EE4\u4E0D\u4F1A\u6267\u884C\u3002",
      commandDone: "\u547D\u4EE4\u5DF2\u5B8C\u6210\u3002",
      commandFailed: "\u547D\u4EE4\u5931\u8D25\u3002",
      commandUnknown:
        "\u547D\u4EE4\u7ED3\u679C\u672A\u77E5\u3002\u8BF7\u9605\u8BFB\u4E0B\u65B9\u8BF4\u660E\u3002",
      commandStarted:
        "\u547D\u4EE4\u5DF2\u542F\u52A8\uFF0C\u53EF\u80FD\u4ECD\u5728\u8FD0\u884C\u4E2D\u3002",
      commandStopUnknown:
        "\u5DF2\u505C\u6B62\uFF0C\u4F46\u7ED3\u679C\u672A\u77E5\u3002\u8BF7\u8BB0\u5F55\u5982\u4E0B\u3002",
      commandCancelled: "\u547D\u4EE4\u5DF2\u53D6\u6D88\u3002",
      commandStillRunning:
        "\u5DF2\u505C\u6B62\u3002\u547D\u4EE4\u4ECD\u5728\u8FD0\u884C\u4E2D\u3002",
      commandAcknowledged:
        "\u5DF2\u8BB0\u5F55\u3002\u73B0\u5728\u8BB0\u5F55\u53D1\u751F\u4E86\u4EC0\u4E48\uFF0C\u4EE5\u4FBF\u4EFB\u52A1\u7EE7\u7EED\u3002",
      outcomeRecorded: (outcome: string) => `已记录：${outcome}。这是您的陈述， Kloster 并未看到。`,
      outcomeBlocks: (outcome: string) => `已记录：${outcome}。任务将在此解决前保持暂停。`,
    },
    facts: {
      label: "\u4E8B\u5B9E",
      task: "\u4EFB\u52A1",
      status: "\u72B6\u6001",
      mode: "\u5DE5\u4F5C\u65B9\u5F0F",
      steps: "\u6B65\u9AA4",
      actions: "\u64CD\u4F5C",
      context: "\u6BCF\u6B21\u8BF7\u6C42\u7684\u6587\u672C",
      contextValue: (count: string) => `${count} 个字符以内`,
      contextUnknown: "\u672A\u77E5",
    },
    plan: "\u8BA1\u5212",
    planNote:
      "\u8FD9\u662F\u6A21\u578B\u7684\u8BA1\u5212\u3002\u5B83\u4E0D\u663E\u793A\u54EA\u4E9B\u6B65\u9AA4\u5DF2\u5B8C\u6210\u3002",
    activity: "\u53D1\u751F\u4E86\u4EC0\u4E48",
    summary: "\u6A21\u578B\u58F0\u79F0\u505A\u4E86\u4EC0\u4E48",
    summaryNote:
      "\u8FD9\u662F\u6A21\u578B\u81EA\u5DF1\u7684\u8D26\u6237\u3002\u8FD9\u91CC\u6CA1\u6709\u4EFB\u4F55\u786E\u8BA4\u4FE1\u606F\u3002",
    noSummary: "\u6A21\u578B\u672A\u751F\u6210\u6458\u8981\u3002",
    openPanel: "\u6253\u5F00\u4EFB\u52A1\u9762\u677F",
    status: {
      created: "\u5F00\u59CB",
      planning: "\u89C4\u5212\u4E2D",
      executing_model: "\u7B49\u5F85\u6A21\u578B",
      executing_tools: "\u6B63\u5728\u9879\u76EE\u4E2D\u8FDB\u884C",
      awaiting_approval: "\u7B49\u5F85\u60A8\u7684\u51B3\u5B9A",
      awaiting_operation_results: "\u6682\u505C",
      resuming: "\u7EE7\u7EED",
      completed: "\u5B8C\u6210",
      failed: "\u5931\u8D25",
      cancelled: "\u5DF2\u505C\u6B62",
      interrupted: "\u4E2D\u65AD",
    },
    mark: {
      ok: "\u5B8C\u6210",
      warning: "\u6CE8\u610F",
      pending: "\u7B49\u5F85",
      error: "\u9519\u8BEF",
      info: "\u7B14\u8BB0",
    },
    step: {
      planned: "\u8BA1\u5212\u5DF2\u5199",
      planChanged: "\u8BA1\u5212\u5DF2\u66F4\u6539",
      saved: (count: number) => `保存了第 ${count} 步`,
      create: (path: string) => `创建 ${path}`,
      modify: (path: string) => `更改 ${path}`,
      delete: (path: string) => `删除 ${path}`,
      nothingRun: "\u5176\u4E2D\u672A\u6267\u884C\u4EFB\u4F55\u5185\u5BB9",
      readFile: (path: string) => `读取 ${path}`,
      listFiles: (path: string) => `检查了 ${path} 个文件`,
      searchFiles: (query: string) => `搜索了 ${query}`,
      projectInfo: "\u5DF2\u68C0\u67E5\u9879\u76EE\u8BE6\u60C5",
      runCommand: (command: string) => `命令 ${command}`,
    },
    /** Titles the host writes into the history of a task. */
    timeline: {
      "Run completed": "\u4EFB\u52A1\u5B8C\u6210",
      "Run failed": "\u4EFB\u52A1\u5931\u8D25",
      "Run cancelled": "\u4EFB\u52A1\u7EC8\u6B62",
      "Answer cut off at its length limit":
        "\u7B54\u6848\u5728\u957F\u5EA6\u9650\u5236\u5904\u88AB\u622A\u65AD",
      "Completion assessed": "\u7ED3\u679C\u5DF2\u68C0\u67E5",
      "Context refreshed": "\u91CD\u65B0\u8BFB\u53D6\u9879\u76EE",
      "Run resumed": "\u4EFB\u52A1\u7EE7\u7EED",
      "Model request outcome unknown": "\u6A21\u578B\u672A\u8FD4\u56DE\u4EFB\u4F55\u7B54\u6848",
      "Run recovered": "\u4EFB\u52A1\u5DF2\u6062\u590D",
      "Stale lease cleared": "\u65E7\u9501\u5DF2\u79FB\u9664",
      "Run interrupted": "\u4EFB\u52A1\u88AB\u4E2D\u65AD",
      "Operations recovered": "\u66F4\u6539\u5DF2\u6062\u590D",
      "Provisional results finalized": "\u7ED3\u679C\u5DF2\u4FDD\u5B58",
      "Step limit reached": "\u6240\u6709\u5141\u8BB8\u7684\u6B65\u9AA4\u5747\u5DF2\u4F7F\u7528",
      "Tool call limit reached":
        "\u6240\u6709\u5141\u8BB8\u7684\u64CD\u4F5C\u5747\u5DF2\u4F7F\u7528",
      "Continued with a higher limit": "\u7EE7\u7EED\u6267\u884C\u66F4\u591A\u6B65\u9AA4",
      "File operation rejected": "\u6587\u4EF6\u66F4\u6539\u88AB\u62D2\u7EDD",
      "File operation cancelled": "\u6587\u4EF6\u66F4\u6539\u5DF2\u53D6\u6D88",
      "File operation succeeded": "\u6587\u4EF6\u5DF2\u5199\u5165",
      "File operation failed": "\u6587\u4EF6\u66F4\u6539\u5931\u8D25",
      "File operation outcome unknown": "\u6587\u4EF6\u66F4\u6539\u7684\u7ED3\u679C\u672A\u77E5",
      "File operation reconciled": "\u6587\u4EF6\u5DF2\u68C0\u67E5",
      "Command rejected": "\u547D\u4EE4\u88AB\u62D2\u7EDD",
      "Command cancelled": "\u547D\u4EE4\u5DF2\u53D6\u6D88",
      "Command succeeded": "\u547D\u4EE4\u5DF2\u5B8C\u6210",
      "Command failed": "\u547D\u4EE4\u6267\u884C\u5931\u8D25",
      "Command timed out": "\u547D\u4EE4\u8FD0\u884C\u65F6\u95F4\u8017\u5C3D",
      "Command outcome unknown": "\u547D\u4EE4\u7684\u7ED3\u679C\u672A\u77E5",
      "Command outcome acknowledged": "\u5DF2\u8BB0\u5F55\u672A\u77E5\u7ED3\u679C",
      "Command outcome verified": "\u7ED3\u679C\u7531\u60A8\u8BB0\u5F55",
      "Command verification recorded": "\u7ED3\u679C\u7531\u60A8\u8BB0\u5F55",
    } as Record<string, string>,
  },
  extensions: {
    mcpTitle: "MCP 服务器",
    mcpDetail: "MCP 服务器为模型提供更多工具：浏览器、数据库、GitHub 等。",
    mcpWhere: "这些工具在“编辑”和“代理”模式中可用。除非开启自动驾驶，每次调用都要等您批准。",
    addServer: "添加服务器",
    importServers: "粘贴配置",
    noServers: "还没有服务器。请添加一个，或粘贴其说明中的配置。",
    name: "名称",
    kind: "服务器在哪里运行",
    program: "在这台电脑上",
    address: "在互联网上",
    programField: "程序",
    argumentsField: "参数",
    argumentsHint: "每行一个，不加引号。",
    addressField: "地址",
    variables: "变量",
    headers: "请求头",
    variablesHint: "用于密钥，例如 GITHUB_TOKEN。",
    headersHint: "用于密钥，例如 Authorization。",
    valueName: "名称",
    value: "值",
    keepValue: "已保存。留空则保持不变。",
    addValue: "添加值",
    removeValue: "移除此值",
    programNote:
      "该程序将以您的全部用户权限运行。保存前系统会询问您。这些值保存在电脑的密码库中，不会再次显示。",
    addressNote:
      "模型发送给此服务器的内容会离开您的电脑。这些值保存在电脑的密码库中，不会再次显示。",
    saveServer: "保存并连接",
    connecting: "正在连接…",
    check: "连接",
    notChecked: "尚未连接",
    edit: "编辑",
    remove: "移除",
    removeServer: "移除此服务器及其保存的值？",
    removeSkill: "移除此技能？电脑上的文件夹会保留。",
    hideTools: "隐藏工具",
    showTools: "显示工具",
    checkFailed: "无法连接。",
    importTitle: "配置",
    importHint: "其他应用使用的包含 “mcpServers” 的 JSON。其中的值会存入密码库。",
    importAction: "添加服务器",
    importInvalid: "这不是包含 MCP 服务器的配置。",
    skillsTitle: "技能",
    skillsDetail: "技能（skill）是针对某类工作的说明，例如审查代码或撰写版本说明。",
    skillsWhere:
      "在“编辑”和“代理”模式中，模型会看到名称和描述，并在适合任务时读取技能。请只添加您信任的技能。",
    addFolder: "从文件夹添加",
    newSkill: "新建技能",
    noSkills: "还没有技能。请选择包含 SKILL.md 的文件夹，或包含多个技能的文件夹。",
    skillName: "名称",
    skillDescription: "何时使用",
    skillDescriptionHint: "模型根据这段文字决定是否需要该技能。",
    instructions: "说明",
    saveSkill: "保存技能",
    skillsUnchanged: "没有添加任何内容。",
    callReview: "将要发送的确切内容",
    callReach: "服务器会用您给它的权限执行此操作。Kloster 无法限制或撤销。",
    callAsks: "批准后，系统会再询问一次。",
    callApprove: "批准操作",
    callApproved: "已批准。尚未发送任何内容。",
    callSend: "发送",
    callData: "数据",
    action: "操作",
    skillsRead: "读取了技能",
    toolsRead: "查看了工具",
    connected: (count: number) => `${count} 个工具`,
    imported: (count: number) => `已添加：${count} 个服务器。`,
    files: (count: number) => `${count} 个文件`,
    added: (names: string) => `已添加：${names}。`,
    replaced: (names: string) => `已更新：${names}。`,
    refused: (names: string) => `未添加，因为 SKILL.md 不完整或名称重复：${names}。`,
    skipped: (count: number) => `已跳过 ${count} 个文件。图片和含密钥的文件无法使用。`,
    turnOn: (name: string) => `使用 ${name}`,
    editName: (name: string) => `编辑 ${name}`,
    checkName: (name: string) => `连接 ${name}`,
    removeName: (name: string) => `移除 ${name}`,
    readSkill: (name: string) => `读取了技能 ${name}`,
    callStop: "不再等待",
    callStopNote: "服务器仍可能完成该操作。请稍后在服务器上查看。",
    callNotSent: "不会发送任何内容。",
    callStarted: "已发送。服务器尚未答复。",
    callDone: "服务器已答复。",
    callFailed: "服务器报告了错误。",
    callCancelled: "Kloster 不再等待。服务器仍可能已执行该操作，请在服务器上查看。",
    callUnknown:
      "服务器可能已执行该操作，但没有收到答复。请在服务器上查看。Kloster 不会自行重新发送。",
    enterAgain: "请重新输入",
    callStep: (name: string) => `操作 ${name}`,
    readTool: (name: string) => `查看了工具 ${name}`,
  },
  settings: {
    title: "\u8BBE\u7F6E",
    language: "\u8BED\u8A00",
    languageDetail:
      "\u6A21\u578B\u4ECD\u4F1A\u7528\u60A8\u8F93\u5165\u65F6\u4F7F\u7528\u7684\u8BED\u8A00\u56DE\u7B54\u3002",
    modelsTitle: "\u6A21\u578B\u4E0E\u5BC6\u94A5",
    modelsDetail:
      "\u4F7F\u7528\u60A8\u81EA\u5DF1\u7684\u5BC6\u94A5\u8FDE\u63A5\u6A21\u578B\u3002\u5BC6\u94A5\u4FDD\u5B58\u5728\u7535\u8111\u7684\u7CFB\u7EDF\u5BC6\u7801\u5E93\u4E2D\u3002Kloster \u4E0D\u4F1A\u518D\u6B21\u663E\u793A\u5BC6\u94A5\uFF0C\u4E5F\u4E0D\u4F1A\u5C06\u5176\u5199\u5165\u6570\u636E\u5E93\u6216\u65E5\u5FD7\u3002",
    approvalsTitle: "\u901A\u5E38\u9700\u8981\u4F60\u6279\u51C6\u7684\u64CD\u4F5C",
    approvals: [
      {
        title: "\u6587\u4EF6\u66F4\u6539",
        detail:
          "\u5728\u5199\u5165\u4EFB\u4F55\u5185\u5BB9\u4E4B\u524D\uFF0C\u60A8\u4F1A\u9010\u884C\u67E5\u770B\u66F4\u6539\u3002",
      },
      {
        title: "\u547D\u4EE4",
        detail:
          "\u60A8\u9996\u5148\u770B\u5230\u5B8C\u6574\u547D\u4EE4\uFF0C\u7136\u540E\u7CFB\u7EDF\u518D\u6B21\u8BE2\u95EE\u3002\u547D\u4EE4\u4E0D\u9650\u4E8E\u9879\u76EE\u6587\u4EF6\u5939\u3002",
      },
      {
        title: "MCP 服务器的操作",
        detail: "您会先看到服务器、操作和全部数据，然后系统会再询问一次。",
      },
      {
        title: "\u957F\u4EFB\u52A1",
        detail:
          "\u4EFB\u52A1\u5728\u5B8C\u6210\u8BBE\u5B9A\u6B65\u6570\u540E\u505C\u6B62\uFF0C\u5E76\u8BE2\u95EE\u662F\u5426\u7EE7\u7EED\u3002",
      },
    ],
    viewTitle: "\u67E5\u770B",
    reduceMotion: "\u51CF\u5C11\u52A8\u753B",
    reduceMotionDetail: "\u5173\u95ED\u5927\u591A\u6570\u52A8\u753B\u3002",
    newYearLook: "新年装扮",
    newYearLookDetail: "彩灯、帽子和一点雪花，持续到 1 月 14 日。",
    reset: "\u91CD\u7F6E\u89C6\u56FE",
    resetDetail:
      "\u91CD\u7F6E\u83DC\u5355\u3001\u4FA7\u8FB9\u9762\u677F\u3001\u65B0\u4EFB\u52A1\u6A21\u5F0F\u3001\u51CF\u5C11\u52A8\u753B\u548C\u81EA\u52A8\u9A7E\u9A76\u3002\u8BED\u8A00\u3001\u6A21\u578B\u548C\u4EFB\u52A1\u4FDD\u6301\u4E0D\u53D8\u3002",
    resetAction: "\u91CD\u7F6E",
    aboutTitle: "\u5173\u4E8E Kloster",
    version: "\u7248\u672C",
    runsAs: "\u8FD0\u884C\u65B9\u5F0F",
    desktopApp: "\u684C\u9762\u5E94\u7528",
    browserPreview: "\u6D4F\u89C8\u5668\u9884\u89C8",
    checking: "\u6B63\u5728\u68C0\u67E5...",
    system: "\u7CFB\u7EDF",
    data: "\u60A8\u7684\u6570\u636E",
    dataDetail:
      "\u4EFB\u52A1\u548C\u8BBE\u7F6E\u4FDD\u7559\u5728\u6B64\u7535\u8111\u3002\u65E0\u9700\u8D26\u6237\u3002",
    early:
      "\u8FD9\u662F\u65E9\u671F\u7248\u672C\u3002\u67D0\u4E9B\u529F\u80FD\u53EF\u80FD\u4ECD\u4F1A\u66F4\u6539\u6216\u51FA\u9519\u3002",
    tabsLabel: "\u8BBE\u7F6E\u5206\u533A",
    tabGeneral: "\u901A\u7528",
    tabSafety: "\u5B89\u5168",
    tabHelp: "\u5E2E\u52A9",
    defaultMode: "\u65B0\u4EFB\u52A1\u6A21\u5F0F",
    defaultModeDetail:
      "\u65B0\u5EFA\u4EFB\u52A1\u65F6\u9ED8\u8BA4\u9009\u62E9\u7684\u6A21\u5F0F\uFF1A\u63D0\u95EE\u3001\u7F16\u8F91\u6216\u4EE3\u7406\u3002",
    shortcutsTitle: "\u952E\u76D8\u5FEB\u6377\u952E",
    shortcutNewTask: "\u65B0\u4EFB\u52A1",
    shortcutSettings: "\u8BBE\u7F6E",
    shortcutSidebar: "\u663E\u793A\u6216\u9690\u85CF\u83DC\u5355",
    shortcutSidePanel: "\u663E\u793A\u6216\u9690\u85CF\u4FA7\u8FB9\u9762\u677F",
    currentModel: "\u5F53\u524D\u6A21\u578B",
    currentModelDetail:
      "\u7528\u4E8E\u65B0\u4EFB\u52A1\u3002\u4F60\u53EF\u4EE5\u5728\u4EFB\u4F55\u4EFB\u52A1\u4E2D\u66F4\u6539\u3002",
    safetyAutopilotNote:
      "\u81EA\u52A8\u9A7E\u9A76\u9ED8\u8BA4\u5173\u95ED\u3002\u53EA\u80FD\u5728\u4EFB\u52A1\u5DE5\u5177\u680F\u4E2D\u5F00\u542F\uFF0C\u5E76\u4E14\u5FC5\u987B\u5728\u90A3\u91CC\u63A5\u53D7\u98CE\u9669\u3002\u5B83\u53EA\u5728\u8BE5\u4EFB\u52A1\u4E2D\u5DE5\u4F5C\uFF0C\u8FBE\u5230\u4E0A\u9650\u65F6\u7B49\u5F85\u60A8\uFF1B\u9047\u5230\u9519\u8BEF\u3001\u672A\u77E5\u7ED3\u679C\u6216\u5173\u95ED\u5E94\u7528\u65F6\u4F1A\u5173\u95ED\u3002",
    safetyAutopilotOn:
      "\u6709\u4E00\u4E2A\u4EFB\u52A1\u5DF2\u5F00\u542F\u81EA\u52A8\u9A7E\u9A76\u3002\u8BF7\u5728\u8BE5\u4EFB\u52A1\u7684\u5DE5\u5177\u680F\u4E2D\u5173\u95ED\u3002",
    limitsTitle: "\u4EFB\u52A1\u9650\u5236",
    limitsEdit: "\u7F16\u8F91\uFF1A10 \u6B65\u548C 40 \u6B21\u5DE5\u5177\u64CD\u4F5C\u3002",
    limitsAgent:
      "\u4EE3\u7406\uFF1A25 \u6B65\u548C 100 \u6B21\u5DE5\u5177\u64CD\u4F5C\u3002\u201C\u7EE7\u7EED\u201D\u4F1A\u663E\u793A\u8FD8\u5269\u591A\u5C11\u989D\u5EA6\u3002",
    supportTitle: "\u652F\u6301",
    supportDetail:
      "\u95EE\u9898\u3001\u9519\u8BEF\u548C\u60F3\u6CD5\uFF1A\u8BF7\u5199\u4FE1\u7ED9\u6211\u4EEC\u3002",
    privacyTitle: "\u9690\u79C1\u4E0E\u7F51\u7EDC",
    privacyLocal:
      "\u4EFB\u52A1\u3001\u9879\u76EE\u548C\u8BBE\u7F6E\u4FDD\u5B58\u5728\u6B64\u7535\u8111\u7684\u672C\u5730\u6570\u636E\u5E93\u4E2D\u3002",
    privacyNoTracking:
      "\u6CA1\u6709\u8D26\u6237\u3001\u5206\u6790\u6216\u9065\u6D4B\u3002\u53EA\u6709\u4F60\u590D\u5236\u6216\u901A\u8FC7\u90AE\u4EF6\u53D1\u9001\u65F6\uFF0C\u95EE\u9898\u62A5\u544A\u624D\u4F1A\u79BB\u5F00\u7535\u8111\u3002",
    privacyNetwork:
      "只有您的模型服务商、您添加的 MCP 服务器以及检查更新时的 GitHub 会收到网络请求。不会向 Kloster 发送任何内容。",
  },
  shell: {
    skipToContent: "\u8DF3\u8FC7\u5185\u5BB9",
    navigation: "\u4E3B\u5BFC\u822A",
    sections: "\u90E8\u5206",
    openNavigation: "\u6253\u5F00\u5BFC\u822A",
    closeNavigation: "\u5173\u95ED\u5BFC\u822A",
    closeNavigationOverlay: "\u5173\u95ED\u5BFC\u822A\u8986\u76D6\u5C42",
    collapseSidebar: "\u6298\u53E0\u4FA7\u8FB9\u680F",
    expandSidebar: "\u5C55\u5F00\u4FA7\u8FB9\u680F",
    home: "\u9996\u9875",
    projects: "\u9879\u76EE",
    task: "\u4EFB\u52A1",
    settings: "\u8BBE\u7F6E",
    newTask: "\u65B0\u4EFB\u52A1",
    recentTasks: "\u6700\u8FD1\u4EFB\u52A1",
    waitingForYou: "\u7B49\u5F85\u4E2D",
    working: "\u5DE5\u4F5C\u533A",
    searchTasks: "\u641C\u7D22\u4EFB\u52A1",
    searchPlaceholder: "\u641C\u7D22\u4EFB\u52A1\u548C\u6D88\u606F",
    closeSearch: "\u5173\u95ED\u641C\u7D22",
    noTasksWithoutProject: "\u6253\u5F00\u9879\u76EE\u67E5\u770B\u5176\u4EFB\u52A1\u3002",
    noTasksInProject:
      "\u60A8\u7684\u7B2C\u4E00\u4E2A\u4EFB\u52A1\u5C06\u663E\u793A\u5728\u8FD9\u91CC\u3002",
    nothingFound:
      "\u672A\u627E\u5230\u4EFB\u4F55\u5185\u5BB9\u3002\u8BF7\u5C1D\u8BD5\u5176\u4ED6\u5355\u8BCD\u3002",
    loadingTasks: "\u6B63\u5728\u52A0\u8F7D\u4EFB\u52A1\u2026",
    tasksFailed: "\u65E0\u6CD5\u52A0\u8F7D\u4EFB\u52A1\u3002",
    messages: "\u6D88\u606F",
    foundMessages: "\u627E\u5230 {0} \u6761\u6D88\u606F\u3002",
    searching: "\u6B63\u5728\u641C\u7D22\u2026",
    searchFailed: "\u65E0\u6CD5\u641C\u7D22\u6D88\u606F\u3002",
    openPanel: "\u6253\u5F00\u4FA7\u8FB9\u9762\u677F",
    closePanel: "\u5173\u95ED\u4FA7\u8FB9\u9762\u677F",
    modelNeedsApp: "\u9700\u8981\u684C\u9762\u5E94\u7528",
    modelChecking: "\u6B63\u5728\u68C0\u67E5\u6A21\u578B...",
    modelStatusFailed: "\u6A21\u578B\u72B6\u6001\u4E0D\u53EF\u7528",
    modelConnected: (name: string) => `${name} 已连接`,
    modelNotConnected: (name: string) => `${name} 未连接`,
    chooseModel: "\u9009\u62E9\u6A21\u578B",
    connectModel: "\u8FDE\u63A5\u6A21\u578B",
    crashTitle: "\u53D1\u751F\u9519\u8BEF",
    crashDetail:
      "Kloster \u9047\u5230\u610F\u5916\u9519\u8BEF\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u4EE5\u7EE7\u7EED\u3002\u60A8\u7684\u6587\u4EF6\u672A\u53D7\u5F71\u54CD\u3002",
    reload: "\u91CD\u65B0\u52A0\u8F7D",
  },
  updates: {
    title: "\u66F4\u65B0",
    detail:
      "Kloster \u8BE2\u95EE GitHub \u662F\u5426\u6709\u65B0\u7248\u672C\u3002\u60A8\u7684\u4EE3\u7801\u3001\u4EFB\u52A1\u548C\u5BC6\u94A5\u4E0D\u4F1A\u88AB\u53D1\u9001\u3002",
    look: "\u67E5\u627E\u65B0\u7248\u672C",
    lookDetail:
      "\u5F53 Kloster \u6253\u5F00\u4E14\u6BCF\u5929\u4E24\u6B21\u65F6\uFF0C\u5B83\u4E0D\u4F1A\u5728\u6CA1\u6709\u60A8\u7684\u60C5\u51B5\u4E0B\u5B89\u88C5\u4EFB\u4F55\u4E1C\u897F\u3002",
    off: "\u6B64\u7248\u672C\u65E0\u6CD5\u67E5\u627E\u65B0\u7248\u672C\u3002\u5F53\u6709\u65B0\u7248\u672C\u65F6\uFF0C\u8BF7\u8986\u76D6\u6B64\u7248\u672C\u8FDB\u884C\u5B89\u88C5\u3002",
    checking: "\u6B63\u5728\u67E5\u627E\u65B0\u7248\u672C...",
    newest: "\u60A8\u62E5\u6709\u6700\u65B0\u7248\u672C\u3002",
    current: (version: string) => `您拥有版本 ${version}。`,
    notChecked: "\u5C1A\u672A\u68C0\u67E5\u3002",
    checkNow: "\u7ACB\u5373\u68C0\u67E5",
    available: (version: string) => `版本 ${version} 已发布`,
    whatsNew: "\u6709\u4EC0\u4E48\u65B0\u5185\u5BB9",
    installDetail:
      "Kloster \u5173\u95ED\u5E76\u91CD\u65B0\u6253\u5F00\u65F6\uFF0C\u60A8\u7684\u4EFB\u52A1\u548C\u8BBE\u7F6E\u4FDD\u6301\u4E0D\u53D8\u3002",
    install: "\u66F4\u65B0\u5E76\u91CD\u542F",
    downloading: (percent: number | null) =>
      percent === null ? "\u6B63\u5728\u4E0B\u8F7D..." : `正在下载... ${percent}%`,
    installing: "\u6B63\u5728\u5B89\u88C5...",
    byHand:
      "\u8BF7\u5728\u6B64\u5730\u5740\u4E0B\u8F7D .deb \u6587\u4EF6\u5E76\u8986\u76D6\u6B64\u7248\u672C\u8FDB\u884C\u5B89\u88C5\uFF1A",
    sidebar: (version: string) => `更新至 ${version}`,
  },
  workflow: {
    emptyTitle: "\u6682\u65E0\u5F85\u5904\u7406\u4EFB\u52A1",
    emptyNoTask:
      "\u6253\u5F00\u8BE5\u4EFB\u52A1\u4EE5\u67E5\u770B\u5176\u66F4\u6539\u3001\u547D\u4EE4\u53CA\u7ED3\u679C\u3002",
    empty:
      "\u5F53\u4EFB\u52A1\u5728\u60A8\u9879\u76EE\u4E2D\u8FD0\u884C\u65F6\uFF0C\u66F4\u6539\u3001\u547D\u4EE4\u53CA\u7ED3\u679C\u5C06\u663E\u793A\u4E8E\u6B64\u3002",
    loading: "\u6B63\u5728\u52A0\u8F7D\u4EFB\u52A1\u2026",
    choose: "\u8FD0\u884C\u65B9\u5F0F",
    restorable:
      "\u8BE5\u4EFB\u52A1\u5DF2\u4E22\u5931\u4F4D\u7F6E\u3002\u60A8\u53EF\u4EE5\u5728\u4E0B\u65B9\u6062\u590D\u5B83\u3002",
    requestUnknown:
      "\u672A\u77E5\u6A21\u578B\u662F\u5426\u6536\u5230\u4E86\u6700\u540E\u4E00\u6761\u8BF7\u6C42\u3002\u5B83\u4E0D\u4F1A\u81EA\u52A8\u91CD\u590D\u53D1\u9001\u3002",
    used: (steps: string, actions: string) => `使用了 ${steps} 步和 ${actions} 个动作`,
    execution: {
      not_started: "\u5C1A\u672A\u5B8C\u6210",
      claimed: "\u5F00\u59CB",
      applying_or_starting: "\u5F00\u59CB",
      starting: "\u5F00\u59CB",
      running: "\u8FD0\u884C\u4E2D",
      succeeded: "\u5DF2\u5B8C\u6210",
      failed: "\u5931\u8D25",
      timed_out: "\u65F6\u95F4\u8017\u5C3D",
      cancelled: "\u5DF2\u53D6\u6D88",
      unknown: "\u7ED3\u679C\u672A\u77E5",
      not_required: "\u65E0\u9700\u64CD\u4F5C",
    },
    result: "\u7ED3\u679C",
    files: {
      title: "\u6587\u4EF6\u66F4\u6539",
      loading: "\u6B63\u5728\u52A0\u8F7D\u66F4\u6539...",
      none: "\u8BE5\u4EFB\u52A1\u672A\u66F4\u6539\u4EFB\u4F55\u6587\u4EF6\u3002",
      list: "\u6587\u4EF6\u66F4\u6539",
    },
    commands: {
      title: "\u547D\u4EE4",
      loading: "\u6B63\u5728\u52A0\u8F7D\u547D\u4EE4\u2026",
      none: "\u8BE5\u4EFB\u52A1\u672A\u6267\u884C\u4EFB\u4F55\u547D\u4EE4\u3002",
      list: "\u4EFB\u52A1\u7684\u547D\u4EE4",
      noReason: "\u672A\u63D0\u4F9B\u539F\u56E0\u3002",
      cancel: "\u505C\u6B62\u547D\u4EE4",
      cancelNote:
        "\u4EC5\u505C\u6B62\u8BE5\u547D\u4EE4\u3002\u4EFB\u52A1\u4FDD\u6301\u6253\u5F00\u72B6\u6001\u3002",
      output: "\u8F93\u51FA",
      errors: "\u9519\u8BEF",
      cut: "\u8F93\u51FA\u90E8\u5206\u88AB\u622A\u65AD\u3002",
    },
    unknown: {
      warning:
        "\u547D\u4EE4\u53EF\u80FD\u5DF2\u6267\u884C\uFF0C\u4F46\u7ED3\u679C\u672A\u77E5\u3002\u5B83\u4E0D\u4F1A\u81EA\u52A8\u91CD\u65B0\u5F00\u59CB\u3002",
      acknowledgeNote:
        "\u9996\u5148\u786E\u8BA4\u60A8\u5DF2\u770B\u5230\u6B64\u5185\u5BB9\u3002\u7136\u540E\u8BB0\u5F55\u53D1\u751F\u4E86\u4EC0\u4E48\u3002",
      acknowledge: "\u6211\u5DF2\u770B\u5230\u6B64\u5185\u5BB9",
      recorded: "\u60A8\u8BB0\u5F55\u7684\u5185\u5BB9",
      stillNeeded: "\u5F85\u786E\u8BA4",
      explain:
        "\u8BF7\u81EA\u884C\u68C0\u67E5\u5E76\u8BF4\u660E\u60C5\u51B5\u3002\u8FD9\u662F\u60A8\u7684\u4E2A\u4EBA\u9648\u8FF0\uFF0C\u5E76\u975E Kloster \u6240\u89C1\u5185\u5BB9\u3002\u82E5\u4EC5\u90E8\u5206\u8FD0\u884C\u6216\u60A8\u4E0D\u4E86\u89E3\uFF0C\u4EFB\u52A1\u5C06\u6682\u505C\u3002",
      outcome: "\u53D1\u751F\u4E86\u4EC0\u4E48",
      choose: "\u9009\u62E9\u2026",
      outcomes: {
        completed: "\u5DF2\u8FD0\u884C\u81F3\u7ED3\u675F",
        not_applied: "\u672A\u8FD0\u884C",
        partial: "\u4EC5\u90E8\u5206\u8FD0\u884C",
        unresolved: "\u6211\u4E0D\u4E86\u89E3",
      },
      note: "\u5907\u6CE8",
      noteText: (text: string) => `备注：${text}`,
      recordedAt: (time: string) => `已记录 ${time}`,
      record: "\u4FDD\u5B58\u7ED3\u679C",
    },
    waiting: {
      title: "\u7B49\u5F85\u4E2D",
      approvals: (count: number) => `${enCount(count, "\u51B3\u5B9A", "\u51B3\u5B9A")} 项待完成`,
      executions: (count: number) =>
        `${enCount(count, "\u5DF2\u6279\u51C6\u64CD\u4F5C", "\u5DF2\u6279\u51C6\u7684\u64CD\u4F5C")}未完成`,
      unknown: (count: number) => `${enCount(count, "\u7ED3\u679C", "\u7ED3\u679C")} 未知`,
    },
    resume: {
      title: "\u7EE7\u7EED\u4EFB\u52A1",
      settleFirst: "\u8BF7\u5148\u786E\u8BA4\u4EE5\u4E0B\u4E8B\u9879\uFF1A",
      loading: "\u6B63\u5728\u52A0\u8F7D\u7ED3\u679C\u2026",
      unavailable: "\u65E0\u6CD5\u52A0\u8F7D\u7ED3\u679C\u3002",
      running: "\u7EE7\u7EED\u4E2D\u2026",
      ended: {
        completed: "\u4EFB\u52A1\u5DF2\u5B8C\u6210\u3002",
        failed: "\u4EFB\u52A1\u65E0\u6CD5\u7EE7\u7EED\u3002",
        paused: "\u4EFB\u52A1\u5DF2\u7B49\u5F85\u60A8\u518D\u6B21\u64CD\u4F5C\u3002",
        cancelled: "\u4EFB\u52A1\u5DF2\u88AB\u505C\u6B62\u3002",
      },
    },
    blockers: {
      filesPending: (count: number) =>
        `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")}等待您的决定`,
      filesNotWritten: (count: number) =>
        `${enCount(count, "\u5DF2\u6279\u51C6\u7684\u6587\u4EF6\u53D8\u66F4", "\u5DF2\u6279\u51C6\u7684\u6587\u4EF6\u66F4\u6539")}未写入`,
      filesRunning: (count: number) =>
        `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")}正在写入中`,
      filesUnknown: (count: number) =>
        `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")}出现未知结果。请检查文件`,
      commandsPending: (count: number) =>
        `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}等待您的决定`,
      commandsNotRun: (count: number) =>
        `${enCount(count, "\u5DF2\u6279\u51C6\u7684\u547D\u4EE4", "\u5DF2\u6279\u51C6\u7684\u547D\u4EE4")}未执行`,
      commandsRunning: (count: number) =>
        `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}仍在运行中`,
      commandsUnseen: (count: number) =>
        `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}出现未知结果。请确认您是否已查看过它`,
      commandsUnrecorded: (count: number) =>
        `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}出现未知结果。请记录发生的情况`,
      commandsUnsettled: (count: number) =>
        `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}仅部分执行或未完全确定`,
    },
    controls: {
      title: "\u505C\u6B62\u6216\u6062\u590D",
      stopNote:
        "\u505C\u6B62\u4EFB\u52A1\u5E76\u4E22\u5F03\u5C1A\u672A\u5199\u5165\u7684\u5DF2\u6279\u51C6\u66F4\u6539\u3002\u5DF2\u8FD0\u884C\u7684\u547D\u4EE4\u5DF2\u6709\u81EA\u5DF1\u7684\u505C\u6B62\u6309\u94AE\u3002",
      restore: "\u6062\u590D\u4EFB\u52A1",
      restoring: "\u6B63\u5728\u6062\u590D\u4EFB\u52A1\u2026",
      restored: (status: string) => `已恢复。任务为 ${status}。`,
    },
    /** How a finished task ended and what confirms it. */
    completion: {
      verification_confirmed: {
        label: "\u4EFB\u52A1\u5B8C\u6210\uFF0C\u68C0\u67E5\u901A\u8FC7",
        note: "\u4EC5\u8FD9\u4E9B\u68C0\u67E5\u8986\u76D6\u7684\u5185\u5BB9\u5DF2\u786E\u8BA4\u3002",
      },
      partially_verified: {
        label: "\u4EFB\u52A1\u5B8C\u6210\uFF0C\u90E8\u5206\u68C0\u67E5",
        note: "\u67D0\u4E9B\u68C0\u67E5\u672A\u901A\u8FC7\uFF0C\u6216\u5176\u540E\u6587\u4EF6\u5DF2\u66F4\u6539\u3002",
      },
      execution_confirmed: {
        label: "\u4EFB\u52A1\u5B8C\u6210\uFF0C\u672A\u8FDB\u884C\u68C0\u67E5",
        note: "\u60A8\u6279\u51C6\u7684\u5185\u5BB9\u5DF2\u5B8C\u6210\uFF0C\u4F46\u65E0\u6D4B\u8BD5\u6216\u6784\u5EFA\u786E\u8BA4\u7ED3\u679C\u3002",
      },
      unverified: {
        label: "\u4EFB\u52A1\u5B8C\u6210\uFF0C\u672A\u8FDB\u884C\u68C0\u67E5",
        note: "\u65E0\u6D4B\u8BD5\u6216\u6784\u5EFA\u786E\u8BA4\u7ED3\u679C\u3002",
      },
    },
    checks: {
      title: "\u68C0\u67E5",
      detail:
        "\u6D4B\u8BD5\u3001\u6784\u5EFA\u53CA\u5176\u4ED6\u547D\u4EE4\uFF0C\u4EE5\u9A8C\u8BC1\u7ED3\u679C\u662F\u5426\u6709\u6548\u3002",
      loading: "\u6B63\u5728\u52A0\u8F7D\u68C0\u67E5...",
      count: (count: number) => enCount(count, "\u68C0\u67E5", "\u68C0\u67E5"),
      unavailable: "\u65E0\u6CD5\u52A0\u8F7D\u6B64\u4EFB\u52A1\u7684\u68C0\u67E5\u3002",
      see: "\u67E5\u770B\u68C0\u67E5",
      seeFailed: "\u67E5\u770B\u5931\u8D25\u7684\u68C0\u67E5",
      status: {
        passed: "\u901A\u8FC7",
        failed: "\u5931\u8D25",
        stale: "\u5DF2\u8FC7\u671F",
        partial: "\u90E8\u5206\u5B8C\u6210",
        unverified: "\u672A\u786E\u8BA4",
        none: "\u672A\u68C0\u67E5",
      },
      failed: "\u81F3\u5C11\u6709\u4E00\u4E2A\u68C0\u67E5\u5931\u8D25\u3002",
      unverified: "\u6CA1\u6709\u901A\u8FC7\u7684\u68C0\u67E5\u786E\u8BA4\u6B64\u4EFB\u52A1\u3002",
      partial: "\u90E8\u5206\u68C0\u67E5\u672A\u901A\u8FC7\u6216\u5DF2\u8FC7\u671F\u3002",
      incomplete: "\u8BC1\u660E\u4E0D\u5B8C\u6574\uFF0C\u56E0\u6B64\u4E0D\u7B97\u901A\u8FC7\u3002",
      stale: "\u68C0\u67E5\u5DF2\u8FC7\u671F\u3002\u8BF7\u91CD\u65B0\u8FD0\u884C\u3002",
      maybeStale:
        "\u65E0\u6CD5\u786E\u5B9A\u68C0\u67E5\u662F\u5426\u4ECD\u6709\u6548\u3002\u8BF7\u91CD\u65B0\u8FD0\u884C\u4EE5\u786E\u4FDD\u3002",
      missing: "\u7F3A\u5931\u5185\u5BB9",
      evidence: {
        observed_exit: "Kloster \u5DF2\u770B\u5230\u7ED3\u679C",
        user_attested: "\u7ED3\u679C\u7531\u60A8\u8BB0\u5F55",
        timed_out: "\u65F6\u95F4\u8017\u5C3D",
        cancelled: "\u5DF2\u53D6\u6D88",
        unknown: "\u7ED3\u679C\u672A\u77E5",
      },
      freshness: {
        fresh: "\u5DF2\u66F4\u65B0",
        stale: "\u7248\u672C\u5DF2\u8FC7\u671F",
        unknown: "\u53EF\u80FD\u5DF2\u8FC7\u671F",
      },
      kind: {
        test: "\u6D4B\u8BD5",
        build: "\u6784\u5EFA",
        lint: "\u4EE3\u7801\u98CE\u683C",
        typecheck: "\u7C7B\u578B",
        format: "\u683C\u5F0F\u5316",
        unknown: "\u5176\u4ED6\u547D\u4EE4",
      },
      notStopped: "\u672A\u786E\u8BA4\u8BE5\u547D\u4EE4\u5DF2\u505C\u6B62",
      countsCut:
        "\u8F93\u51FA\u90E8\u5206\u88AB\u622A\u65AD\uFF0C\u56E0\u6B64\u8FD9\u4E9B\u6570\u5B57\u53EF\u80FD\u4E0D\u5B8C\u6574\u3002",
      countsUnclear:
        "\u8F93\u51FA\u683C\u5F0F\u672A\u88AB\u5B8C\u5168\u8BC6\u522B\uFF0C\u56E0\u6B64\u8FD9\u4E9B\u6570\u5B57\u53EF\u80FD\u4E0D\u5B8C\u6574\u3002",
      countsNote: "\u6570\u5B57\u6765\u81EA\u547D\u4EE4\u7684\u8F93\u51FA\u3002",
      lastLines: "\u6700\u540E\u51E0\u884C\uFF1A",
      staleReasons: {
        user_attested: "\u7ED3\u679C\u7531\u60A8\u8BB0\u5F55",
        timed_out: "\u547D\u4EE4\u56E0\u65F6\u95F4\u8017\u5C3D\u800C\u7EC8\u6B62",
        cancelled: "\u547D\u4EE4\u5DF2\u53D6\u6D88",
        outcome_unknown: "\u547D\u4EE4\u7684\u7ED3\u679C\u672A\u77E5",
        evidence_unavailable: "\u7ED3\u679C\u672A\u4FDD\u5B58",
        termination_unconfirmed: "\u672A\u786E\u8BA4\u8BE5\u547D\u4EE4\u5DF2\u505C\u6B62",
        execution_not_successful: "\u547D\u4EE4\u4EE5\u9519\u8BEF\u7ED3\u675F",
        non_verification_command: "\u6B64\u547D\u4EE4\u4E0D\u68C0\u67E5\u9879\u76EE",
        fingerprint_unavailable:
          "\u65E0\u6CD5\u786E\u5B9A\u6587\u4EF6\u662F\u5426\u53D1\u751F\u53D8\u5316",
        mutation_during_verification: "\u68C0\u67E5\u671F\u95F4\u53D1\u751F\u7684\u53D8\u5316",
        mutation_after_verification: "\u68C0\u67E5\u540E\u53D1\u751F\u7684\u53D8\u5316",
        workspace_changed_since_verification: "\u68C0\u67E5\u540E\u53D1\u751F\u7684\u53D8\u5316",
      } as Record<string, string>,
      blockers: {
        pending_file_operations: "\u90E8\u5206\u6587\u4EF6\u66F4\u6539\u5C1A\u672A\u89E3\u51B3",
        active_file_operations: "\u90E8\u5206\u6587\u4EF6\u4ECD\u5728\u5199\u5165\u4E2D",
        unknown_file_operations: "\u6587\u4EF6\u53D8\u5316\u7684\u7ED3\u679C\u672A\u77E5",
        failed_file_operations: "\u6587\u4EF6\u66F4\u6539\u5931\u8D25",
        pending_commands: "\u67D0\u4E9B\u547D\u4EE4\u7B49\u5F85\u60A8\u7684\u51B3\u5B9A",
        active_commands: "\u67D0\u4E9B\u547D\u4EE4\u4ECD\u5728\u8FD0\u884C\u4E2D",
        failed_commands: "\u547D\u4EE4\u6267\u884C\u5931\u8D25",
        timed_out_commands: "\u547D\u4EE4\u8D85\u65F6",
        cancelled_commands: "\u547D\u4EE4\u5DF2\u53D6\u6D88",
        unknown_commands: "\u547D\u4EE4\u7ED3\u679C\u672A\u77E5",
        user_attested_evidence:
          "\u552F\u4E00\u8BC1\u660E\u662F\u60A8\u8BB0\u5F55\u7684\u5185\u5BB9",
        stale_verification: "\u68C0\u67E5\u5DF2\u8FC7\u65F6",
        later_failed_or_stale_verification:
          "\u8F83\u65B0\u7684\u68C0\u67E5\u5931\u8D25\u6216\u5DF2\u8FC7\u65F6",
        fingerprint_unavailable:
          "\u65E0\u6CD5\u786E\u5B9A\u6587\u4EF6\u662F\u5426\u53D1\u751F\u53D8\u5316",
      } as Record<string, string>,
      happened: "\u7A76\u7ADF\u53D1\u751F\u4E86\u4EC0\u4E48",
      nothingHappened:
        "\u672A\u53D1\u751F\u4EFB\u4F55\u66F4\u6539\u4E5F\u672A\u6267\u884C\u4EFB\u4F55\u547D\u4EE4\u3002",
      did: {
        filesDone: (count: number) =>
          `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")}已写入`,
        filesFailed: (count: number) =>
          `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")} 失败`,
        filesRejected: (count: number) =>
          `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")}被拒绝`,
        filesUnknown: (count: number) =>
          `${enCount(count, "\u6587\u4EF6\u53D8\u66F4", "\u6587\u4EF6\u53D8\u66F4")} 未知`,
        commandsDone: (count: number) => `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}已完成`,
        commandsFailed: (count: number) => `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")} 失败`,
        commandsRejected: (count: number) =>
          `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}被拒绝`,
        commandsTimedOut: (count: number) =>
          `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}超时`,
        commandsCancelled: (count: number) =>
          `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}已取消`,
        commandsUnknown: (count: number) =>
          `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")} 未知`,
        commandsRecorded: (count: number) =>
          `${enCount(count, "\u547D\u4EE4", "\u547D\u4EE4")}由您记录`,
      },
      latest: "\u6700\u65B0\u68C0\u67E5",
      noLatest: "\u5C1A\u672A\u6267\u884C\u4EFB\u4F55\u68C0\u67E5\u3002",
      noCommand: "\u547D\u4EE4\u672A\u4FDD\u5B58",
      ranAt: (time: string) => `运行 ${time}`,
      toCommands: "\u524D\u5F80\u547D\u4EE4\u5217\u8868",
      earlier: "\u6240\u6709\u68C0\u67E5",
      showingLatest: (shown: number, total: number) => `显示最新的 ${shown} 和 ${total}。`,
      outputStart: "\u5F00\u59CB\u8F93\u51FA",
      outputEnd: "\u7ED3\u675F\u8F93\u51FA",
      errorsStart: "\u9519\u8BEF\u5F00\u59CB",
      errorsEnd: "\u9519\u8BEF\u7ED3\u675F",
    },
  },
};
