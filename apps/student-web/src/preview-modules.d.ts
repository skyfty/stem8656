declare module '@scratch/scratch-render' {
  const RenderWebGL: new (canvas: HTMLCanvasElement) => {
    dispose?: () => void;
  };
  export default RenderWebGL;
}

declare module '@scratch/scratch-vm' {
  const VirtualMachine: new () => {
    attachRenderer: (renderer: unknown) => void;
    attachStorage: (storage: unknown) => void;
    greenFlag?: () => void;
    loadProject: (project: ArrayBuffer) => Promise<void>;
    quit?: () => void;
    start: () => void;
    stopAll?: () => void;
  };
  export default VirtualMachine;
}

declare module 'skulpt' {
  const Sk: Record<string, any>;
  export default Sk;
}
