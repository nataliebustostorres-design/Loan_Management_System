import { readFileSync } from "node:fs";
import express from "express";
import swaggerUi from "swagger-ui-express";

const openApiDocument = JSON.parse(
  readFileSync(new URL("../../../docs/openapi.json", import.meta.url), "utf8"),
);

const uiOptions = {
  customSiteTitle: "Loan Management System API",
  swaggerUrl: "/api-docs/openapi.json",
};

const docsRouter = express.Router({ mergeParams: true });

docsRouter.route("/openapi.json").get((req, res) => {
  res.json(openApiDocument);
});

docsRouter.use(swaggerUi.serveFiles(undefined, uiOptions));
docsRouter.get("/", swaggerUi.setup(undefined, uiOptions));

export default docsRouter;
