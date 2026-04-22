import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  const size = parseInt(request.nextUrl.searchParams.get('size') || '192');

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#1A1A1A',
          color: '#FBF7F0',
          fontFamily: 'Georgia, serif',
          fontWeight: 900,
          fontSize: size * 0.55,
          letterSpacing: '-0.03em',
        }}
      >
        W
      </div>
    ),
    { width: size, height: size }
  );
}
