// PERSONAL LOANS (admin only)
// Who I borrowed from, who I lent to, and what has been paid back.
// Separate from the shop: nothing here touches sales, profit or reports.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = ["borrowed", "repaid", "lent", "received"];

const migrationFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
  "009_loans.sql"
);

// The tables are created on first use, so no manual migration step is needed
let ready = null;
function ensureTables(pool) {
  if (!ready) {
    ready = readFile(migrationFile, "utf8")
      .then((sql) => pool.query(sql))
      .catch((error) => {
        ready = null;
        throw error;
      });
  }
  return ready;
}

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function text(value, max) {
  const clean = String(value ?? "").trim().slice(0, max);
  return clean || null;
}

function money(value) {
  const number = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(number) ? number : NaN;
}

function validDate(value) {
  const clean = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : null;
}

function isId(value) {
  return /^[0-9a-f-]{36}$/i.test(String(value || ""));
}

// Per-person totals. i_owe = borrowed - repaid, owes_me = lent - received
const BALANCES = `
  SELECT
    p.id, p.name, p.phone, p.note, p.created_at,
    COALESCE(SUM(e.amount) FILTER (WHERE e.type = 'borrowed'), 0)::float AS borrowed,
    COALESCE(SUM(e.amount) FILTER (WHERE e.type = 'repaid'), 0)::float AS repaid,
    COALESCE(SUM(e.amount) FILTER (WHERE e.type = 'lent'), 0)::float AS lent,
    COALESCE(SUM(e.amount) FILTER (WHERE e.type = 'received'), 0)::float AS received,
    COUNT(e.id)::int AS entry_count,
    MAX(e.entry_date)::text AS last_date
  FROM public.loan_people p
  LEFT JOIN public.loan_entries e ON e.person_id = p.id
`;

function withBalance(row) {
  const iOwe = Math.round((row.borrowed - row.repaid) * 100) / 100;
  const owesMe = Math.round((row.lent - row.received) * 100) / 100;
  return { ...row, i_owe: iOwe, owes_me: owesMe, net: Math.round((owesMe - iOwe) * 100) / 100 };
}

async function personBalance(db, personId) {
  const result = await db.query(`${BALANCES} WHERE p.id = $1 GROUP BY p.id`, [personId]);
  return result.rows[0] ? withBalance(result.rows[0]) : null;
}

export function registerLoanRoutes(app, pool, requireAdmin) {
  const handle = (fn) => async (req, res) => {
    try {
      await ensureTables(pool);
      await fn(req, res);
    } catch (error) {
      if (!error.status) console.error("Loan route error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Something went wrong. Please try again.",
      });
    }
  };

  // ALL PEOPLE WITH BALANCES + TOTALS
  app.get(
    "/api/admin/loans",
    requireAdmin,
    handle(async (req, res) => {
      const result = await pool.query(`${BALANCES} GROUP BY p.id ORDER BY MAX(e.entry_date) DESC NULLS LAST, p.created_at DESC`);
      const people = result.rows.map(withBalance);

      const totals = people.reduce(
        (sum, person) => ({
          i_owe: sum.i_owe + Math.max(person.i_owe, 0),
          owes_me: sum.owes_me + Math.max(person.owes_me, 0),
          borrowed: sum.borrowed + person.borrowed,
          repaid: sum.repaid + person.repaid,
          lent: sum.lent + person.lent,
          received: sum.received + person.received,
          // after cutting what I owe a person against what they owe me
          pay_net: sum.pay_net + Math.max(-person.net, 0),
          receive_net: sum.receive_net + Math.max(person.net, 0),
        }),
        { i_owe: 0, owes_me: 0, borrowed: 0, repaid: 0, lent: 0, received: 0, pay_net: 0, receive_net: 0 }
      );
      totals.net = totals.owes_me - totals.i_owe;

      res.json({ success: true, people, totals });
    })
  );

  // ONE PERSON WITH EVERY ENTRY
  app.get(
    "/api/admin/loans/people/:id",
    requireAdmin,
    handle(async (req, res) => {
      if (!isId(req.params.id)) throw fail("Person not found.", 404);

      const person = await personBalance(pool, req.params.id);
      if (!person) throw fail("Person not found.", 404);

      const entries = await pool.query(
        `
        SELECT id, type, amount::float AS amount, entry_date::text AS entry_date, note, created_at
        FROM public.loan_entries
        WHERE person_id = $1
        ORDER BY entry_date DESC, created_at DESC
        `,
        [req.params.id]
      );

      res.json({ success: true, person, entries: entries.rows });
    })
  );

  // ADD A PERSON (optionally with a first entry)
  app.post(
    "/api/admin/loans/people",
    requireAdmin,
    handle(async (req, res) => {
      const name = text(req.body?.name, 120);
      if (!name || name.length < 2) throw fail("Enter the person's name.");

      const created = await pool.query(
        `
        INSERT INTO public.loan_people (name, phone, note)
        VALUES ($1, $2, $3)
        RETURNING id
        `,
        [name, text(req.body?.phone, 30), text(req.body?.note, 1000)]
      );

      res.status(201).json({ success: true, person: await personBalance(pool, created.rows[0].id) });
    })
  );

  // EDIT A PERSON
  app.put(
    "/api/admin/loans/people/:id",
    requireAdmin,
    handle(async (req, res) => {
      if (!isId(req.params.id)) throw fail("Person not found.", 404);
      const name = text(req.body?.name, 120);
      if (!name || name.length < 2) throw fail("Enter the person's name.");

      const updated = await pool.query(
        `
        UPDATE public.loan_people
        SET name = $2, phone = $3, note = $4, updated_at = NOW()
        WHERE id = $1
        RETURNING id
        `,
        [req.params.id, name, text(req.body?.phone, 30), text(req.body?.note, 1000)]
      );
      if (!updated.rows[0]) throw fail("Person not found.", 404);

      res.json({ success: true, person: await personBalance(pool, req.params.id) });
    })
  );

  // DELETE A PERSON AND ALL THEIR ENTRIES
  app.delete(
    "/api/admin/loans/people/:id",
    requireAdmin,
    handle(async (req, res) => {
      if (!isId(req.params.id)) throw fail("Person not found.", 404);
      const removed = await pool.query("DELETE FROM public.loan_people WHERE id = $1 RETURNING id", [req.params.id]);
      if (!removed.rows[0]) throw fail("Person not found.", 404);
      res.json({ success: true });
    })
  );

  // ADD AN ENTRY: a new loan or a repayment
  app.post(
    "/api/admin/loans/entries",
    requireAdmin,
    handle(async (req, res) => {
      const personId = req.body?.person_id;
      const type = String(req.body?.type || "");
      const amount = money(req.body?.amount);
      const date = validDate(req.body?.entry_date) || new Date().toISOString().slice(0, 10);

      if (!isId(personId)) throw fail("Choose a person.");
      if (!TYPES.includes(type)) throw fail("Choose what happened.");
      if (!(amount > 0)) throw fail("Enter an amount above 0.");
      if (amount > 100000000) throw fail("The amount is too large.");

      const person = await personBalance(pool, personId);
      if (!person) throw fail("Person not found.", 404);

      // A repayment can't be more than what is still due
      if (type === "repaid" && amount > person.i_owe + 0.001) {
        throw fail(
          person.i_owe > 0
            ? `You only owe ${person.name} ৳${person.i_owe.toLocaleString("en-US")}.`
            : `You don't owe ${person.name} anything right now.`
        );
      }
      if (type === "received" && amount > person.owes_me + 0.001) {
        throw fail(
          person.owes_me > 0
            ? `${person.name} only owes you ৳${person.owes_me.toLocaleString("en-US")}.`
            : `${person.name} doesn't owe you anything right now.`
        );
      }

      await pool.query(
        `
        INSERT INTO public.loan_entries (person_id, type, amount, entry_date, note, created_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [personId, type, amount, date, text(req.body?.note, 500), req.admin?.email || null]
      );

      res.status(201).json({ success: true, person: await personBalance(pool, personId) });
    })
  );

  // CUT OFF (katakati): when I owe a person AND they owe me, cancel the
  // smaller amount on both sides. Recorded as a paid-back + got-back pair.
  app.post(
    "/api/admin/loans/people/:id/settle",
    requireAdmin,
    handle(async (req, res) => {
      if (!isId(req.params.id)) throw fail("Person not found.", 404);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT id FROM public.loan_people WHERE id = $1 FOR UPDATE", [req.params.id]);

        const person = await personBalance(client, req.params.id);
        if (!person) throw fail("Person not found.", 404);

        const amount = Math.round(Math.min(person.i_owe, person.owes_me) * 100) / 100;
        if (!(amount > 0)) throw fail("There is nothing to cut off: money is owed in only one direction.");

        const note = "Cut off against each other";
        const date = validDate(req.body?.entry_date) || new Date().toISOString().slice(0, 10);
        for (const type of ["repaid", "received"]) {
          await client.query(
            `
            INSERT INTO public.loan_entries (person_id, type, amount, entry_date, note, created_by)
            VALUES ($1, $2, $3, $4, $5, $6)
            `,
            [req.params.id, type, amount, date, note, req.admin?.email || null]
          );
        }

        await client.query("COMMIT");
        res.json({ success: true, amount, person: await personBalance(pool, req.params.id) });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })
  );

  // DELETE AN ENTRY (a mistake)
  app.delete(
    "/api/admin/loans/entries/:id",
    requireAdmin,
    handle(async (req, res) => {
      if (!isId(req.params.id)) throw fail("Entry not found.", 404);
      const removed = await pool.query(
        "DELETE FROM public.loan_entries WHERE id = $1 RETURNING person_id",
        [req.params.id]
      );
      if (!removed.rows[0]) throw fail("Entry not found.", 404);
      res.json({ success: true, person: await personBalance(pool, removed.rows[0].person_id) });
    })
  );
}
