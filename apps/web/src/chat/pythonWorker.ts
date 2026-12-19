/**
 * Sandbox worker entry (M4): Vite bundles this as a module worker chunk;
 * it is constructed only when a python turn runs (pythonSandbox.ts), so
 * Pyodide never loads on the main bundle path. The sandbox worker
 * lazy-loads the interpreter from the self-hosted indexURL on first run.
 */
import "@manimize/sandbox/worker";
