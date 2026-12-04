// Copies the website files into dist/ for Netlify (server code and docs stay out of the public site).
import { cpSync, mkdirSync, rmSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of ["index.html", "lab.html", "admin.html", "404.html", "css", "js", "images"]) cpSync(f, "dist/" + f, { recursive: true });
console.log("Built dist/");
