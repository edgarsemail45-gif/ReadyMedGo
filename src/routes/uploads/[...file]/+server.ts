import { error } from '@sveltejs/kit';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
  try {
    const filePath = join(process.cwd(), 'uploads', params.file);
    
    if (!existsSync(filePath)) {
      throw error(404, 'File not found');
    }
    
    const fileBuffer = readFileSync(filePath);
    const ext = params.file.split('.').pop()?.toLowerCase();
    
    let contentType = 'application/octet-stream';
    if (ext === 'png') contentType = 'image/png';
    else if (ext === 'jpg' || ext === 'jpeg') contentType = 'image/jpeg';
    else if (ext === 'gif') contentType = 'image/gif';
    else if (ext === 'svg') contentType = 'image/svg+xml';
    else if (ext === 'pdf') contentType = 'application/pdf';
    
    return new Response(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000'
      }
    });
  } catch (err) {
    console.error('Error serving upload file:', err);
    throw error(500, 'Internal server error');
  }
};
