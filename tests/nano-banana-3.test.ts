import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { MODELS, MODEL_LIST } from '../src/services/models.ts';
import { generateImages } from '../src/services/replicate.ts';
import handler from '../api/replicate.ts';

const model = 'google/nano-banana-3';
const context = { prompt: 'A caterpillar in a white guayabera', aspectRatio: '16:9', resolution: '8K', count: 1, referenceImages: [] };
const originalFetch = globalThis.fetch;
const originalReader = globalThis.FileReader;
const originalToken = process.env.REPLICATE_API_TOKEN;
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.FileReader = originalReader;
  if (originalToken === undefined) delete process.env.REPLICATE_API_TOKEN;
  else process.env.REPLICATE_API_TOKEN = originalToken;
});

test('Nano Banana 3 is selectable with 8K, references and editing', () => {
  assert.equal(MODEL_LIST.filter(m => m.slug === model).length, 1);
  assert.deepEqual(MODELS[model].resolutions, ['1K', '2K', '4K', '8K']);
  assert.equal(MODELS[model].supportsBaseImage, true);
  assert.equal(MODELS[model].maxRefs, 14);
});

test('text generation uses the published Replicate input contract', () => {
  assert.deepEqual(MODELS[model].buildInput(context), {
    prompt: context.prompt, aspect_ratio: '16:9', resolution: '8K',
    output_format: 'jpg', transparent_background: false, thinking_level: 'high',
  });
});

test('transparent edits pass base image first, references, PNG and minimal thinking', () => {
  const input = MODELS[model].buildInput({ ...context, baseImage: 'base', referenceImages: ['ref'], transparentBackground: true, thinkingLevel: 'minimal', seed: 42 });
  assert.deepEqual(input.image_input, ['base', 'ref']);
  assert.equal(input.output_format, 'png');
  assert.equal(input.transparent_background, true);
  assert.equal(input.thinking_level, 'minimal');
  assert.equal('seed' in input, false);
});

test('14-image limit counts the base image and rejects overflow', () => {
  assert.equal((MODELS[model].buildInput({ ...context, baseImage: 'base', referenceImages: Array(13).fill('ref') }).image_input as string[]).length, 14);
  assert.throws(() => MODELS[model].buildInput({ ...context, baseImage: 'base', referenceImages: Array(14).fill('ref') }), /14 input images total/);
});

test('client fans out batches and does not leak Nano Banana settings to older models', async () => {
  const requests: any[] = [];
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(init!.body as string));
    return Response.json({ images: ['data:image/jpeg;base64,AA=='] });
  };
  const result = await generateImages(context.prompt, { model, count: 4, imageSize: '8K', transparentBackground: true, thinkingLevel: 'minimal' });
  assert.equal(result.images.length, 4);
  assert.equal(requests.length, 4);
  for (const request of requests) {
    assert.equal(request.model, model);
    assert.equal(request.input.resolution, '8K');
    assert.equal(request.input.thinking_level, 'minimal');
    assert.equal(request.input.output_format, 'png');
    assert.equal('number_of_images' in request.input, false);
  }
  await generateImages('older model', { model: 'google/nano-banana-2.1', imageSize: '8K', transparentBackground: true, thinkingLevel: 'minimal' });
  const older = requests.at(-1).input;
  assert.equal(older.resolution, '1K');
  assert.equal(older.output_format, 'jpg');
  assert.equal('thinking_level' in older, false);
  assert.equal('transparent_background' in older, false);
});

test('client downloads CDN results into data URLs for editing and downloads', async () => {
  const urls: string[] = [];
  globalThis.fetch = async url => {
    urls.push(String(url));
    return url === '/api/replicate'
      ? Response.json({ images: ['https://replicate.delivery/output.png'] })
      : new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } });
  };
  // FileReader is a browser API; emulate its blob-to-data-URL boundary in Node.
  globalThis.FileReader = class {
    result = '';
    onload = () => {};
    async readAsDataURL(blob: Blob) {
      this.result = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
      this.onload();
    }
  } as any;
  assert.deepEqual((await generateImages('test', { model })).images, ['data:image/png;base64,AQID']);
  assert.deepEqual(urls, ['/api/replicate', 'https://replicate.delivery/output.png']);
});

test('failed CDN download surfaces an error instead of an expired gallery URL', async () => {
  globalThis.fetch = async url => url === '/api/replicate'
    ? Response.json({ images: ['https://replicate.delivery/output.png'] })
    : new Response('', { status: 503 });
  await assert.rejects(generateImages('test', { model }), /Failed to download generated image: 503/);
});

test('server accepts Nano Banana 3 and returns URLs without downloading oversized output', async () => {
  process.env.REPLICATE_API_TOKEN = 'test-only-token';
  const calls: string[] = [];
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    assert.equal(JSON.parse(init!.body as string).input.resolution, '8K');
    return Response.json({ status: 'succeeded', output: 'https://replicate.delivery/large.png' });
  };
  let code = 0;
  let body: any;
  const res = { status(value: number) { code = value; return this; }, json(value: unknown) { body = value; }, setHeader() {}, end() {} };
  await handler({ method: 'POST', body: { model, input: MODELS[model].buildInput(context) } }, res);
  assert.equal(code, 200);
  assert.deepEqual(body, { images: ['https://replicate.delivery/large.png'] });
  assert.deepEqual(calls, ['https://api.replicate.com/v1/models/google/nano-banana-3/predictions']);
});
