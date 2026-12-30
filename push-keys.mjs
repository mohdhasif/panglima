// Creates a Web Push key pair in .env.local for local use. Existing keys are kept.
import { generateVAPIDKeys } from "web-push";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const file = ".env.local";
if (existsSync(file) && readFileSync(file, "utf8").includes("VAPID_PRIVATE_KEY")) {
  console.log("Keys already exist in " + file);
} else {
  const k = generateVAPIDKeys();
  appendFileSync(
    file,
    `\nVITE_VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}\nVAPID_SUBJECT=https://panglima-journal.pages.dev\n`,
  );
  console.log("Keys written to " + file + ". Do not commit this file.");
}
