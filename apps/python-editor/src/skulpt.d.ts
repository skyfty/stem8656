declare module 'skulpt' {
  const Sk: {
    builtinFiles?: { files?: Record<string, string> };
    configure(options: {
      output: (text: string) => void;
      read: (filename: string) => string;
    }): void;
    importMainWithBody(
      name: string,
      dumpJS: boolean,
      code: string,
      canSuspend: boolean,
    ): unknown;
    misceval: {
      asyncToPromise<T>(value: () => T): Promise<unknown>;
    };
  };
  export { Sk };
  export default Sk;
}
