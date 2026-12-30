import { beforeEach } from "vitest";
import { gameLogger, LogLevel } from "../../src/utils/gameLogger";

gameLogger.setLogLevel(LogLevel.ERROR);
gameLogger.configure({ enableConsoleLog: false });

beforeEach(() => {
  // LLM settings and language live in localStorage; start every test clean.
  localStorage.clear();
});
