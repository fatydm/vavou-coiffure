const AIRTABLE_API_URL = "https://api.airtable.com/v0";

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function parseReview(record) {
  const fields = record?.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    throw new Error("Un avis Airtable ne contient pas de champs valides.");
  }

  const name = fields["Nom affiché"];
  const rating = fields.Note;
  const comment = fields.Commentaire;
  const date = typeof fields.Date === "string" ? fields.Date.slice(0, 10) : "";
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;

  if (fields.Statut !== "Approuvé" || fields["Autorisation de publication"] !== true) return null;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80) {
    throw new Error("Le champ « Nom affiché » d’un avis Airtable est invalide.");
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Le champ « Note » d’un avis Airtable doit être compris entre 1 et 5.");
  }
  if (typeof comment !== "string" || !comment.trim() || comment.trim().length > 2000) {
    throw new Error("Le champ « Commentaire » d’un avis Airtable est invalide.");
  }
  if (!parsedDate || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw new Error("Le champ « Date » d’un avis Airtable est invalide.");
  }

  return {
    name: name.trim(),
    rating,
    comment: comment.trim(),
    date
  };
}

async function getApprovedReviews(config) {
  const reviews = [];
  let offset;

  do {
    const url = new URL(
      `${AIRTABLE_API_URL}/${encodeURIComponent(config.baseId)}/${encodeURIComponent(config.tableId)}`
    );
    url.searchParams.set("pageSize", "100");
    url.searchParams.set("filterByFormula", 'AND({Statut} = "Approuvé", {Autorisation de publication})');
    url.searchParams.set("sort[0][field]", "Date");
    url.searchParams.set("sort[0][direction]", "desc");
    if (offset) url.searchParams.set("offset", offset);

    const response = await config.fetchImpl(url, {
      headers: { Authorization: `Bearer ${config.token}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      throw new Error(`Airtable a répondu avec le statut ${response.status}.`);
    }

    const result = await response.json();
    if (!result || !Array.isArray(result.records)) {
      throw new Error("La réponse Airtable ne contient pas de liste d’avis valide.");
    }

    reviews.push(...result.records.map(parseReview).filter(Boolean));
    offset = result.offset;
  } while (offset);

  return reviews;
}

function createReviewsHandler(options = {}) {
  const config = {
    token: options.token ?? process.env.AIRTABLE_PERSONAL_ACCESS_TOKEN,
    baseId: options.baseId ?? process.env.AIRTABLE_BASE_ID,
    tableId: options.tableId ?? process.env.AIRTABLE_REVIEWS_TABLE_ID,
    fetchImpl: options.fetchImpl ?? fetch
  };

  return async (request, response) => {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      return response.end();
    }

    if (!config.token || !config.baseId || !config.tableId) {
      return sendJson(response, 503, {
        message: "La section des avis sera disponible une fois Airtable configuré."
      });
    }

    try {
      const reviews = await getApprovedReviews(config);
      const average = reviews.length
        ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length
        : null;

      return sendJson(response, 200, {
        reviews,
        total: reviews.length,
        average: average === null ? null : Number(average.toFixed(1))
      });
    } catch (error) {
      console.error("Chargement des avis Airtable impossible:", error);
      return sendJson(response, 502, {
        message: "Impossible de charger les avis depuis Airtable pour le moment."
      });
    }
  };
}

module.exports = { createReviewsHandler };
