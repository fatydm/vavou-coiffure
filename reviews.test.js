const assert = require("node:assert/strict");
const test = require("node:test");
const { createReviewsHandler } = require("./reviews");

function invoke(handler, method = "GET") {
  const response = {
    headers: {},
    writeHead(statusCode, headers = {}) {
      this.statusCode = statusCode;
      this.headers = headers;
      return this;
    },
    end(body = "") {
      this.body = body;
    }
  };

  return Promise.resolve(handler({ method }, response)).then(() => ({
    status: response.statusCode,
    headers: response.headers,
    body: response.body ? JSON.parse(response.body) : null
  }));
}

test("returns only approved Airtable reviews and computes the average across pages", async () => {
  const requests = [];
  const handler = createReviewsHandler({
    token: "test-token",
    baseId: "app-test",
    tableId: "tbl-reviews",
    fetchImpl: async (url, options) => {
      requests.push({ url: new URL(url), options });
      if (requests.length === 1) {
        return new Response(JSON.stringify({
          records: [{
            fields: {
              "Nom affiché": "Camille",
              Note: 5,
              Commentaire: "Très bon accueil.",
              Date: "2026-11-20",
              Statut: "Approuvé",
              "Autorisation de publication": true
            }
          }],
          offset: "next-page"
        }), { status: 200 });
      }

      return new Response(JSON.stringify({
        records: [
          {
            fields: {
              "Nom affiché": "Alex",
              Note: 3,
              Commentaire: "Une belle expérience.",
              Date: "2026-11-18",
              Statut: "Approuvé",
              "Autorisation de publication": true
            }
          },
          {
            fields: {
              "Nom affiché": "Brouillon",
              Note: 1,
              Commentaire: "Avis non publié.",
              Date: "2026-11-17",
              Statut: "En attente",
              "Autorisation de publication": true
            }
          }
        ]
      }), { status: 200 });
    }
  });

  const result = await invoke(handler);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    reviews: [
      { name: "Camille", rating: 5, comment: "Très bon accueil.", date: "2026-11-20" },
      { name: "Alex", rating: 3, comment: "Une belle expérience.", date: "2026-11-18" }
    ],
    total: 2,
    average: 4
  });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].options.headers.Authorization, "Bearer test-token");
  assert.equal(
    requests[0].url.searchParams.get("filterByFormula"),
    'AND({Statut} = "Approuvé", {Autorisation de publication})'
  );
  assert.equal(requests[1].url.searchParams.get("offset"), "next-page");
});

test("reports missing Airtable configuration without making a request", async () => {
  let called = false;
  const handler = createReviewsHandler({
    fetchImpl: async () => {
      called = true;
      throw new Error("Should not fetch without configuration");
    }
  });

  const result = await invoke(handler);
  assert.equal(result.status, 503);
  assert.match(result.body.message, /Airtable configuré/);
  assert.equal(called, false);
});

test("allows only GET requests", async () => {
  const result = await invoke(createReviewsHandler(), "POST");
  assert.equal(result.status, 405);
  assert.equal(result.headers.Allow, "GET");
});
