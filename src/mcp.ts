// Transport boundary only. No endpoint, credentials or network activity in this build.
export interface ServerTool {
  name: string;
  description: string;
  permissions: readonly string[];
}
export interface McpTransport {
  discover(): Promise<readonly ServerTool[]>;
  invoke(
    name: string,
    args: Readonly<Record<string, unknown>>,
  ): Promise<unknown>;
  close(): Promise<void>;
}
export class Integration {
  private tools: readonly ServerTool[] = [];
  private transport?: McpTransport;
  constructor(
    readonly server: string,
    private approve: (details: string) => Promise<boolean>,
  ) {}
  async connect(factory: () => Promise<McpTransport>) {
    await this.disconnect();
    if (
      !(await this.approve(
        "Подключиться и запросить инструменты · " + this.server,
      ))
    )
      return;
    this.transport = await factory();
    try {
      this.tools = await this.transport.discover();
    } catch (e) {
      await this.disconnect();
      throw e;
    }
  }
  get status() {
    return {
      server: this.server,
      connected: !!this.transport,
      tools: this.tools,
    };
  }
  async call(name: string, args: Record<string, unknown>) {
    const tool = this.tools.find((t) => t.name === name);
    const channel = this.transport;
    const payload = JSON.stringify(args);
    if (
      !tool ||
      !channel ||
      !(await this.approve(
        JSON.stringify({ server: this.server, tool, payload }),
      )) ||
      channel !== this.transport
    )
      throw Error("Нет согласия");
    return channel.invoke(name, JSON.parse(payload));
  }
  async disconnect() {
    const old = this.transport;
    this.transport = undefined;
    this.tools = [];
    await old?.close();
  }
}
