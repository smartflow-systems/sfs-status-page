import express, { type Request, Response, NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";

const app = express();

// Replit deploys sit behind a proxy: trust one proxy hop so req.ip is the
// real client IP and per-IP rate limits apply per visitor, not per proxy.
app.set("trust proxy", 1);

// Per-minute request budget (RATE_LIMIT_PER_MINUTE, default 60). The global
// limiter allows 5x that across the whole app; the public status API gets
// the strict per-minute budget itself (see server/api/routes.ts).
const rateLimitPerMinute =
  parseInt(process.env.RATE_LIMIT_PER_MINUTE || "60", 10) || 60;

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: rateLimitPerMinute * 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

// Security headers. The CSP is written for what the client actually loads:
// same-origin bundles, theme CSS/JS and favicon; Google Fonts (stylesheet
// from fonts.googleapis.com, font files from fonts.gstatic.com); inline
// styles, which React libraries apply at runtime (style-src only); and
// workspace logos, which are operator-supplied URLs, so images may be any
// https origin as well as same-origin/data/blob. API calls and the /ws
// WebSocket are same-origin by construction.
//
// Development exception: Vite's React plugin (@vitejs/plugin-react) injects
// an INLINE module script (the fast-refresh "preamble") into the dev
// index.html, and every transformed component module throws
// "@vitejs/plugin-react can't detect preamble" if that script did not run.
// A script-src of 'self' alone makes the browser refuse the inline script,
// so the dev page renders blank. Production is unaffected (the built client
// has no inline scripts), so 'unsafe-inline' is allowed for scripts in
// development only; the production policy below is unchanged.
const isDevelopment = app.get("env") === "development";
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        scriptSrc: isDevelopment ? ["'self'", "'unsafe-inline'"] : ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        formAction: ["'self'"],
      },
    },
  })
);

declare module 'http' {
  interface IncomingMessage {
    rawBody: unknown
  }
}
app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || '5000', 10);
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, async () => {
    log(`serving on port ${port}`);

    log("Monitoring disabled until authentication and SSRF protections are implemented.");
  });

  // Graceful shutdown
  process.on("SIGTERM", () => {
    log("SIGTERM received, shutting down gracefully...");
    server.close(() => {
      log("Server closed");
      process.exit(0);
    });
  });
})();
