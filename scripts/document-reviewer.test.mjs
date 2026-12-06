import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../src/lib/documentReviewer.js', import.meta.url), 'utf8');
function reader(fetch) {
  const context = vm.createContext({ fetch, AbortSignal, console: { error() {} } });
  vm.runInContext(source.replaceAll('export ', '') + '\nglobalThis.readReviewer=readDocumentWithOpenAI;', context);
  return args => context.readReviewer({ instructions: 'Return a reviewer based on the document.', apiKey: 'test-secret', fileName: 'lecture.pdf', pdfData: 'JVBERi0xLjQ=', ...args });
}
const completed = content => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ title: 'Photosynthesis', content }) }] }] });

test('PDF reviewer uses one base64 prefix and a strict title/content schema', async () => {
  const read = reader(async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.input[0].content[0].type, 'input_file');
    assert.equal(body.input[0].content[0].file_data, 'data:application/pdf;base64,JVBERi0xLjQ=');
    assert.equal(body.text.format.type, 'json_schema');
    assert.equal(body.text.format.strict, true);
    assert.deepEqual(body.text.format.schema.required, ['title', 'content']);
    assert.equal(body.store, false);
    return completed('Plants use sunlight to turn water and carbon dioxide into glucose and oxygen.');
  });
  assert.equal((await read()).title, 'Photosynthesis');
});

test('extracted text is sent as text, rather than a PDF file', async () => {
  const read = reader(async (_url, options) => {
    const content = JSON.parse(options.body).input[0].content;
    assert.equal(content.length, 1);
    assert.equal(content[0].type, 'input_text');
    assert.match(content[0].text, /Photosynthesis notes/);
    return completed('A valid study reviewer from extracted notes.');
  });
  await read({ pdfData: null, sourceText: 'Photosynthesis notes' });
});

test('provider failures have distinct safe errors without exposing raw messages', async () => {
  for (const [status, code, param, expected] of [
    [429, 'insufficient_quota', null, 'PROVIDER_BILLING'],
    [429, 'rate_limit_exceeded', null, 'PROVIDER_RATE_LIMIT'],
    [401, 'invalid_api_key', null, 'PROVIDER_ACCESS'],
    [403, 'permission_denied', null, 'PROVIDER_ACCESS'],
    [404, 'model_not_found', null, 'PROVIDER_MODEL'],
    [400, 'invalid_value', 'input[0].content[0].file_data', 'DOCUMENT_REJECTED'],
    [400, 'unsupported_parameter', 'text.format', 'PROVIDER_REQUEST'],
    [413, null, null, 'DOCUMENT_TOO_LARGE'],
    [503, null, null, 'PROVIDER_UNAVAILABLE'],
  ]) {
    const read = reader(async () => Response.json({ error: { code, param, message: 'private raw upstream message test-secret' } }, { status }));
    await assert.rejects(read(), error => error.code === expected && !error.message.includes('test-secret') && !error.message.includes('private raw'));
  }
});

test('timeouts, network failures, incomplete responses, and refusals are explicit', async () => {
  const timeout = reader(async () => { throw Object.assign(new Error('raw'), { name: 'TimeoutError' }); });
  await assert.rejects(timeout(), error => error.code === 'PROVIDER_TIMEOUT' && error.status === 504);
  const offline = reader(async () => { throw new Error('private network details'); });
  await assert.rejects(offline(), error => error.code === 'PROVIDER_NETWORK');
  const incomplete = reader(async () => Response.json({ status: 'incomplete' }));
  await assert.rejects(incomplete(), error => error.code === 'REVIEW_INCOMPLETE');
  const refusal = reader(async () => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No' }] }] }));
  await assert.rejects(refusal(), error => error.code === 'REVIEW_REFUSED');
});

test('malformed success payloads do not become empty or invented reviewers', async () => {
  for (const output of ['not json', '{"title":"A"}', '{"title":"A","content":42}']) {
    const read = reader(async () => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: output }] }] }));
    await assert.rejects(read(), error => error.code === 'REVIEW_INVALID_OUTPUT');
  }
});
