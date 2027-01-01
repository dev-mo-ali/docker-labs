// Reports what this process is allowed to do. Node's own modules only, no npm packages.
const http = require("http");
const fs = require("fs");

const status = fs.readFileSync("/proc/self/status", "utf8");
const field = (name) => status.match(new RegExp(`^${name}:\\s*(\\S+)`, "m"))?.[1];

function canWrite(path) {
  try {
    fs.writeFileSync(path, "test");
    fs.unlinkSync(path);
    return "yes";
  } catch (err) {
    return `no (${err.code})`;
  }
}

http
  .createServer((req, res) => {
    const report = {
      user: `uid=${process.getuid()} gid=${process.getgid()}`,
      capabilities: field("CapEff"),
      noNewPrivileges: field("NoNewPrivs") === "1" ? "on" : "off",
      seccomp: field("Seccomp") === "2" ? "filter on" : "OFF",
      canChangeAppCode: canWrite("/app/test.txt"),
      canWriteTmp: canWrite("/tmp/test.txt"),
    };
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(report, null, 2) + "\n");
  })
  .listen(3000, () => console.log("listening on 3000"));

// PID 1 gets no default signal handling: exit at once on docker stop
process.on("SIGTERM", () => process.exit(0));
