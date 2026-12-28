import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { commandTexts, RemoteReview } from "@/components/durable/mcp-call-review";
import { McpSettings } from "@/components/settings/mcp-settings";
import { SkillSettings } from "@/components/settings/skill-settings";
import type { McpServer, Skill } from "@/services/extensions";
import { getMessages } from "@/i18n";
import { useMcpChecks } from "@/stores/mcp-checks";
import { resetUIStoreForTests } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  desktop: true,
  listMcpServers: vi.fn(),
  saveMcpServer: vi.fn(),
  checkMcpServer: vi.fn(),
  setMcpServerEnabled: vi.fn(),
  removeMcpServer: vi.fn(),
  listSkills: vi.fn(),
  getSkillInstructions: vi.fn(),
  saveSkill: vi.fn(),
  importSkills: vi.fn(),
  setSkillEnabled: vi.fn(),
  removeSkill: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => mocks.desktop,
}));
vi.mock("@/services/extensions", () => mocks);

const server: McpServer = {
  id: "s1",
  name: "github",
  command: "npx",
  arguments: ["-y", "server"],
  url: "",
  secretNames: ["TOKEN"],
  enabled: true,
  tools: [{ name: "search", description: "Finds things", inputSchema: {} }],
  checkedAt: 1,
};
const skill: Skill = {
  id: "k1",
  name: "review",
  description: "Reviews code",
  enabled: true,
  files: ["a.md"],
  updatedAt: 1,
};

beforeEach(() => {
  resetUIStoreForTests();
  useMcpChecks.setState({ checks: {} });
  mocks.desktop = true;

  for (const mock of Object.values(mocks)) {
    if (typeof mock === "function") {
      mock.mockReset().mockResolvedValue(undefined);
    }
  }

  mocks.listMcpServers.mockResolvedValue([]);
  mocks.listSkills.mockResolvedValue([]);
});

describe("McpSettings", () => {
  it("saves a new server and connects to it", async () => {
    const user = userEvent.setup();
    mocks.saveMcpServer.mockImplementation(async () => {
      mocks.listMcpServers.mockResolvedValue([server]);
      return server;
    });
    renderWithProviders(<McpSettings />);

    expect(await screen.findByText(/No servers yet/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add server" }));
    await user.type(screen.getByLabelText("Name"), "github");
    await user.type(screen.getByLabelText("Program"), "npx");
    await user.type(screen.getByLabelText("Arguments"), "-y{enter}server{enter}");
    await user.click(screen.getByRole("button", { name: "Add a value" }));
    const values = within(screen.getByRole("group", { name: "Variables" }));
    await user.type(values.getByLabelText("Name"), "TOKEN");
    await user.type(values.getByLabelText("Value: TOKEN"), "secret");
    await user.click(screen.getByRole("button", { name: "Save and connect" }));

    await waitFor(() => expect(mocks.checkMcpServer).toHaveBeenCalledWith("s1"));
    expect(mocks.saveMcpServer).toHaveBeenCalledWith({
      id: undefined,
      name: "github",
      command: "npx",
      arguments: ["-y", "server"],
      url: "",
      secrets: [{ name: "TOKEN", value: "secret" }],
    });
    expect(await screen.findByText("1 tool")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("secret")).not.toBeInTheDocument();
  });

  it("keeps a saved value that was not typed again", async () => {
    const user = userEvent.setup();
    mocks.listMcpServers.mockResolvedValue([server]);
    mocks.saveMcpServer.mockResolvedValue(server);
    renderWithProviders(<McpSettings />);

    await user.click(await screen.findByRole("button", { name: "Edit github" }));
    expect(screen.getByLabelText("Value: TOKEN")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Save and connect" }));

    await waitFor(() =>
      expect(mocks.saveMcpServer).toHaveBeenCalledWith(
        expect.objectContaining({ id: "s1", secrets: [{ name: "TOKEN", value: null }] }),
      ),
    );
  });

  it("asks for a saved value again when the program changes", async () => {
    const user = userEvent.setup();
    mocks.listMcpServers.mockResolvedValue([server]);
    renderWithProviders(<McpSettings />);

    await user.click(await screen.findByRole("button", { name: "Edit github" }));
    const value = screen.getByLabelText("Value: TOKEN");
    expect(value).toHaveAttribute("placeholder", "Saved. Leave empty to keep it.");
    await user.type(screen.getByLabelText("Program"), "2");
    expect(value).toHaveAttribute("placeholder", "Enter it again");
  });

  it("still shows a failed connection after the page was left", async () => {
    const user = userEvent.setup();
    let fail: (error: unknown) => void = () => undefined;
    mocks.listMcpServers.mockResolvedValue([{ ...server, tools: [], checkedAt: null }]);
    mocks.checkMcpServer.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const page = renderWithProviders(<McpSettings />);

    await user.click(await screen.findByRole("button", { name: "Connect github" }));
    expect(screen.getByRole("switch", { name: "Use github" })).toBeDisabled();
    page.unmount();
    fail({ code: "mcp_connect_failed", message: "npx was not found" });
    renderWithProviders(<McpSettings />);
    expect(await screen.findByRole("alert")).toHaveTextContent("npx was not found");
  });

  it("shows why a server did not connect, and turns off and removes servers", async () => {
    const user = userEvent.setup();
    mocks.listMcpServers.mockResolvedValue([{ ...server, tools: [], checkedAt: null }]);
    mocks.checkMcpServer.mockRejectedValue({
      code: "mcp_connect_failed",
      message: "npx was not found",
    });
    renderWithProviders(<McpSettings />);

    await user.click(await screen.findByRole("button", { name: "Connect github" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not connect to the MCP server.");
    expect(alert).toHaveTextContent("npx was not found");

    await user.click(screen.getByRole("switch", { name: "Use github" }));
    expect(mocks.setMcpServerEnabled).toHaveBeenCalledWith("s1", false);

    await user.click(await screen.findByRole("button", { name: "Remove github" }));
    expect(mocks.removeMcpServer).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(mocks.removeMcpServer).toHaveBeenCalledWith("s1");
  });

  it("adds servers from a pasted configuration and does not keep its text", async () => {
    const user = userEvent.setup();
    mocks.saveMcpServer.mockRejectedValue({ code: "mcp_name_taken", message: "taken" });
    renderWithProviders(<McpSettings />);

    await user.click(await screen.findByRole("button", { name: "Paste configuration" }));
    const field = screen.getByLabelText("Configuration");
    await user.click(field);
    await user.paste("nothing");
    await user.click(screen.getByRole("button", { name: "Add servers" }));
    expect(screen.getByRole("alert")).toHaveTextContent("not a configuration");

    await user.clear(field);
    await user.paste('{"mcpServers":{"a":{"command":"npx","env":{"KEY":"secret"}}}}');
    await user.click(screen.getByRole("button", { name: "Add servers" }));
    expect(await screen.findByText(/a: Another server already has this name/)).toBeInTheDocument();
    expect(field).toHaveValue("");
  });

  it("needs the desktop app", () => {
    mocks.desktop = false;
    renderWithProviders(<McpSettings />);
    expect(screen.getByText(/only in the Kloster desktop app/)).toBeInTheDocument();
    expect(mocks.listMcpServers).not.toHaveBeenCalled();
  });
});

describe("SkillSettings", () => {
  it("adds skills from a folder and says what was left out", async () => {
    const user = userEvent.setup();
    mocks.importSkills.mockImplementation(async () => {
      mocks.listSkills.mockResolvedValue([skill]);
      return { added: ["review"], replaced: [], refused: ["broken"], skippedFiles: 2 };
    });
    renderWithProviders(<SkillSettings />);

    await user.click(await screen.findByRole("button", { name: "Add from folder" }));
    const status = await screen.findByText(/Added: review\./);
    expect(status).toHaveTextContent("broken");
    expect(status).toHaveTextContent("2 files");
    expect(await screen.findByText("Reviews code")).toBeInTheDocument();
  });

  it("writes, changes, and removes a skill", async () => {
    const user = userEvent.setup();
    mocks.listSkills.mockResolvedValue([skill]);
    mocks.getSkillInstructions.mockResolvedValue("Look twice");
    renderWithProviders(<SkillSettings />);

    await user.click(await screen.findByRole("button", { name: "Edit review" }));
    const instructions = await screen.findByDisplayValue("Look twice");
    await user.type(instructions, "!");
    await user.click(screen.getByRole("button", { name: "Save skill" }));
    expect(mocks.saveSkill).toHaveBeenCalledWith({
      id: "k1",
      name: "review",
      description: "Reviews code",
      instructions: "Look twice!",
    });

    await user.click(await screen.findByRole("button", { name: "Remove review" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(mocks.removeSkill).toHaveBeenCalledWith("k1");
  });
});

describe("Skill import", () => {
  it("closes an open form, so that saving it cannot undo the import", async () => {
    const user = userEvent.setup();
    mocks.listSkills.mockResolvedValue([skill]);
    mocks.getSkillInstructions.mockResolvedValue("Old text");
    mocks.importSkills.mockResolvedValue({
      added: [],
      replaced: ["review"],
      refused: [],
      skippedFiles: 0,
    });
    renderWithProviders(<SkillSettings />);

    await user.click(await screen.findByRole("button", { name: "Edit review" }));
    await screen.findByDisplayValue("Old text");
    await user.click(screen.getByRole("button", { name: "Add from folder" }));
    await waitFor(() => expect(screen.queryByDisplayValue("Old text")).not.toBeInTheDocument());
  });
});

describe("RemoteReview", () => {
  it("never calls an action of a server a command", () => {
    const mcp = { server: "github", tool: "send", arguments: "{}" };
    for (const text of Object.values(commandTexts(getMessages(), { mcp }))) {
      expect(text).not.toMatch(/command/i);
    }
  });

  it("shows the whole address of a page and where the reading starts", () => {
    const address = `https://example.com/?q=${"a".repeat(1_000)}`;
    renderWithProviders(<RemoteReview command={{ page: { address, start: 10_000 } }} />);
    const values = screen.getAllByRole("definition");
    expect(values.map((value) => value.textContent)).toEqual([address, "10000"]);
    const texts = commandTexts(getMessages(), { page: { address, start: 0 } });
    expect(Object.values(texts).join(" ")).not.toMatch(/command|server/i);
  });

  it("shows all the data with hidden characters made visible", () => {
    const data = `{"text":"${"a".repeat(3_000)}\u202eend"}`;
    renderWithProviders(
      <RemoteReview command={{ mcp: { server: "github", tool: "send", arguments: data } }} />,
    );
    const values = screen.getAllByRole("definition");
    expect(values[1]).toHaveTextContent("send");
    expect(values[2].textContent).toMatch(/a{3000}.*202E.*end"}$/i);
  });
});
