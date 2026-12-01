export const workspace = {
  getConfiguration: () => ({ get: () => undefined }),
};
export const window = {
  createWebviewPanel: () => ({
    webview: { html: "", onDidReceiveMessage: () => ({ dispose: () => {} }) },
    onDidDispose: () => ({ dispose: () => {} }),
  }),
  showInformationMessage: async () => undefined,
};
export const ViewColumn = { One: 1 };
export const commands = {
  registerCommand: () => ({ dispose: () => {} }),
};
export const env = {};
