import { greet } from "@agenttrace/core";
const el = document.getElementById("root");
if (el) el.textContent = greet();
