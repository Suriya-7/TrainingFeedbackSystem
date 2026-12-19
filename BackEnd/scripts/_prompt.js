import readline from "readline";

// Asks a question in the terminal. hidden=true does not show what is typed
// (and the text never goes through cmd/PowerShell, so $ ! & % ^ are safe).
export function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    const write = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (text) => {
      if (!muted) write(text);
    };
    rl.question(question, (answer) => {
      muted = false;
      if (hidden) process.stdout.write("\n");
      rl.close();
      resolve(answer);
    });
    muted = hidden;
  });
}
