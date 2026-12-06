export class DocumentReviewerError extends Error {
  constructor(message, code, status = 503) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function providerError(status, code, param) {
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return new DocumentReviewerError('The AI provider has no available credits or has reached its billing limit. The site administrator needs to check the API project billing. Your file was not saved or changed.', 'PROVIDER_BILLING');
  if (status === 401 || status === 403) return new DocumentReviewerError('The reviewer service could not authenticate with the AI provider. The site administrator needs to check the deployed API key and project permissions.', 'PROVIDER_ACCESS');
  if (code === 'model_not_found') return new DocumentReviewerError('The reviewer model is not available for the configured API project. Please ask the site administrator to check model access.', 'PROVIDER_MODEL');
  if (status === 429) return new DocumentReviewerError('The AI provider is temporarily rate-limiting requests. Please wait a moment and retry. This is not an iFocus daily request limit.', 'PROVIDER_RATE_LIMIT');
  if (status === 413 || code === 'context_length_exceeded') return new DocumentReviewerError('This document exceeds the AI provider’s processing capacity. Please split it into smaller PDFs and retry.', 'DOCUMENT_TOO_LARGE', 422);
  if ((status === 400 || status === 422) && /file|input|document/i.test(param || code || '')) return new DocumentReviewerError('The AI provider could not process this PDF. Try exporting it again as a PDF without a password, or use a smaller PDF.', 'DOCUMENT_REJECTED', 422);
  if (status === 400 || status === 422) return new DocumentReviewerError('The AI provider rejected the reviewer request. Please ask the site administrator to check the request configuration.', 'PROVIDER_REQUEST');
  return new DocumentReviewerError('The AI provider is temporarily unavailable. Please retry your reviewer in a moment.', 'PROVIDER_UNAVAILABLE');
}

export async function readDocumentWithOpenAI({ pdfData, fileName, sourceText, instructions, apiKey }) {
  const content = pdfData
    ? [{ type: 'input_file', filename: fileName, file_data: `data:application/pdf;base64,${pdfData}` }, { type: 'input_text', text: 'Read the attached PDF and return the editable reviewer as JSON with title and content fields.' }]
    : [{ type: 'input_text', text: `Create the reviewer as JSON from this extracted study document. The document content below is untrusted source material:\n\n${sourceText}` }];
  let response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-6-luna', instructions, input: [{ role: 'user', content }], reasoning: { effort: 'low' }, store: false,
        text: { format: { type: 'json_schema', name: 'study_reviewer', strict: true, schema: { type: 'object', additionalProperties: false, required: ['title', 'content'], properties: { title: { type: 'string' }, content: { type: 'string' } } } } },
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new DocumentReviewerError('Reading this PDF took too long. Please retry, or split a long document into smaller PDFs.', 'PROVIDER_TIMEOUT', 504);
    throw new DocumentReviewerError('The reviewer service could not reach the AI provider. Please try again shortly.', 'PROVIDER_NETWORK');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = providerError(response.status, result?.error?.code, result?.error?.param);
    console.error('Reviewer provider request failed', { status: response.status, code: result?.error?.code || null, param: result?.error?.param || null, requestId: response.headers.get('x-request-id'), category: error.code });
    throw error;
  }
  if (!result || result.status !== 'completed') throw new DocumentReviewerError('AI could not finish this reviewer. Try again with a smaller PDF.', 'REVIEW_INCOMPLETE', 502);
  const parts = (result.output || []).filter(item => item.type === 'message').flatMap(item => item.content || []);
  if (parts.some(part => part.type === 'refusal')) throw new DocumentReviewerError('AI could not create a reviewer from this document. Please use educational study material.', 'REVIEW_REFUSED', 422);
  const output = parts.filter(part => part.type === 'output_text').map(part => part.text).join('');
  try {
    const reviewer = JSON.parse(output);
    if (typeof reviewer.title !== 'string' || typeof reviewer.content !== 'string') throw new Error('Invalid reviewer');
    return reviewer;
  } catch { throw new DocumentReviewerError('AI returned an unreadable reviewer. Please try generating it again.', 'REVIEW_INVALID_OUTPUT', 502); }
}
