#!/usr/bin/env node
// 会員かどうかを確かめる（ターミナルや Codex から直接作るときに、作る前に必ず実行する）
//   node scripts/member-check.mjs
// 会員なら終了コード 0。会員でなければ案内文を出して終了コード 1（そのときは作らない）。
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

process.emitWarning = () => {};
let lic;
let lockMessage = "アシュラ会員専用です。これまでに作ったものは、そのまま手元に残っています。続きを作るには会員に戻ってください。 https://service.if-juku.net/Ashura";
try {
  const m = await import(pathToFileURL(path.join(root, "lib", "ashura", "license.ts")).href);
  lockMessage = m.LOCK_MESSAGE || lockMessage;
  lic = await m.resolveLicense();
} catch (e) {
  console.error("会員の確認ができませんでした（Node.js 24 以上で実行してください）: " + (e && e.message ? e.message : e));
  process.exit(1);
}
if (lic && lic.mode === "full") {
  console.log("会員の確認ができました");
  process.exit(0);
}
console.error((lic && lic.message) || lockMessage);
process.exit(1);
