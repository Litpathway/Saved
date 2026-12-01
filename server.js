// CloudLinux's Node.js selector runs this entry point under Passenger.
const http = require("node:http");
const next = require("next");

const app = next({ dev: false });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  http.createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error("Request failed", error);
      if (!response.headersSent) response.writeHead(500);
      response.end("Internal server error");
    });
  }).listen(process.env.PORT || 3000);
}).catch((error) => {
  console.error("Application failed to start", error);
  process.exitCode = 1;
});
