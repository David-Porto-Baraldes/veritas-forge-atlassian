/**
 * Local Zero-Cost Inspector & Preview Server for Veritas Ledger & Citation Guard
 * Allows judges, developers, and automated UI tests to exercise the exact same
 * Node.js backend actions (`src/index.js`) and Custom UI (`static/veritas-ui/`)
 * locally on http://127.0.0.1:8788 with 0.00 EUR cloud spend.
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {
  getEnterpriseSampleScenario,
  auditEpicLedgerAction,
  verifyConfluenceCitationsAction,
  verifyReceiptAction,
  auditMilestoneEscrowDagAction,
} = require('../src/index');

const STATIC_DIR = path.join(__dirname, '..', 'static', 'veritas-ui');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function createLocalPreviewServer() {
  return http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/api/health') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: true,
            app: 'veritas-forge-atlassian',
            standard: 'HU-PACIOLI-VERITAS-FORGE-v1.0',
            escrowDagStandard: 'HU-VERITAS-MILESTONE-ESCROW-DAG/1.0',
            mcpToolsCount: 4,
            modules: ['rovo:agent', 'rovo:mcp', 'action', 'jira:issuePanel', 'confluence:contentBylineItem'],
          })
        );
        return;
      }

      if (req.method === 'POST' && req.url === '/api/invoke') {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
        }
        const { method, payload } = JSON.parse(body || '{}');
        let result;
        if (method === 'runCustomSimulation' || method === 'verifyConfluenceCitations') {
          const sample = getEnterpriseSampleScenario();
          result = await verifyConfluenceCitationsAction(
            {
              documentTitle: (payload && payload.documentTitle) || 'Q4 CFO Release Sign-Off Memo',
              content: (payload && payload.content) || sample.confluenceExecutiveExcerpt,
              knownIssues: (payload && payload.knownIssues) || sample.knownIssues,
              approvedBudget: (payload && payload.approvedBudget) || sample.approvedBudget,
              useSampleIfEmpty: false,
            },
            null
          );
        } else if (method === 'auditEpicLedger') {
          result = await auditEpicLedgerAction(payload || {}, null);
        } else if (method === 'verifyReceipt') {
          result = await verifyReceiptAction(payload || {});
        } else if (method === 'auditMilestoneEscrowDag') {
          result = await auditMilestoneEscrowDagAction(payload || {}, null);
        } else {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: `Unknown method: ${method}` }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
        return;
      }

      const cleanUrl = (req.url || '/').split('?')[0];
      const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      const fullPath = path.resolve(STATIC_DIR, relPath);
      if (!fullPath.startsWith(STATIC_DIR) || !fs.existsSync(fullPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(fs.readFileSync(fullPath));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err.message }));
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8788);
  const server = createLocalPreviewServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Veritas Forge Local Preview listening on http://127.0.0.1:${port}`);
  });
}

module.exports = { createLocalPreviewServer };
