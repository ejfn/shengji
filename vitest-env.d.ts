declare const jest: {
  fn: (...args: unknown[]) => any;
  spyOn: (...args: unknown[]) => any;
  mock: (...args: unknown[]) => any;
  clearAllMocks: () => void;
  restoreAllMocks: () => void;
  resetAllMocks: () => void;
  requireActual: (path: string) => any;
};

declare namespace jest {
  type Mock<T = any> = any;
  type MockedFunction<T> = any;
}

declare function fail(message?: string): never;
