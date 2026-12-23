import { error } from '@sveltejs/kit';

/** Reads a form, giving up with a 413 as soon as the body exceeds `maxBytes`. */
export async function limitedFormData(request: Request, maxBytes: number): Promise<FormData> {
	let size = 0;
	const body = request.body?.pipeThrough(
		new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
			transform(chunk, controller) {
				size += chunk.length;
				if (size > maxBytes) controller.error(new Error('Body too large'));
				else controller.enqueue(chunk);
			}
		})
	);
	try {
		return await new Response(body, {
			headers: { 'content-type': request.headers.get('content-type') ?? '' }
		}).formData();
	} catch (cause) {
		if (size > maxBytes) error(413, 'Payload Too Large');
		throw cause;
	}
}
