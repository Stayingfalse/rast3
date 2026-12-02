import { type NextRequest, NextResponse } from 'next/server';
import { createChildLogger, logUtils } from '~/utils/logger';

const logger = createChildLogger('icons');

// In-memory cache for icons (will be lost on rebuild, but that's fine)
const iconCache = new Map<string, { data: Buffer; contentType: string; timestamp: number }>();

// Cache duration in milliseconds (24 hours)
const CACHE_DURATION = 24 * 60 * 60 * 1000;

// Cache statistics
const cacheStats = {
  hits: 0,
  misses: 0,
  externalFetches: 0,
  fallbackUses: 0,
};

// Log cache stats every 50 requests
function logCacheStats() {
  const total = cacheStats.hits + cacheStats.misses;
  if (total > 0 && total % 50 === 0) {
    logUtils.logPerformance('icon-cache-hit-rate', ((cacheStats.hits / total) * 100), '%', {
      totalRequests: total,
      hits: cacheStats.hits,
      misses: cacheStats.misses,
      externalFetches: cacheStats.externalFetches,
      fallbackUses: cacheStats.fallbackUses,
    });
  }
}

// Fallback SVG icons for common providers
const fallbackIcons: Record<string, string> = {
  email: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M1.5 8.67v8.58a3 3 0 003 3h15a3 3 0 003-3V8.67l-8.928 5.493a3 3 0 01-3.144 0L1.5 8.67z" />
    <path d="M22.5 6.908V6.75a3 3 0 00-3-3h-15a3 3 0 00-3 3v.158l9.714 5.978a1.5 1.5 0 001.572 0L22.5 6.908z" />
  </svg>`,
  
  google: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
  </svg>`,
  
  github: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
  </svg>`,
  
  discord: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.120.098.246.191.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
  </svg>`,
  
  facebook: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
  </svg>`,
  
  twitch: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
  </svg>`,
  
  reddit: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/>
  </svg>`,
  
  instagram: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
  </svg>`,
  
  tiktok: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
  </svg>`,
  
  nodemailer: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M1.5 8.67v8.58a3 3 0 003 3h15a3 3 0 003-3V8.67l-8.928 5.493a3 3 0 01-3.144 0L1.5 8.67z" />
    <path d="M22.5 6.908V6.75a3 3 0 00-3-3h-15a3 3 0 00-3 3v.158l9.714 5.978a1.5 1.5 0 001.572 0L22.5 6.908z" />
  </svg>`,
};

// Generic fallback icon for unknown providers
const genericFallback = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
</svg>`;

async function fetchExternalIcon(provider: string): Promise<{ data: Buffer; contentType: string } | null> {
  // authjs.dev has no icon for the email providers (a 404 and a warning each
  // time, 1 Dec): ours is built in
  if (provider === "email" || provider === "nodemailer") return null;
  try {
    const url = `https://authjs.dev/img/providers/${provider}.svg`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IconCache/1.0)',
      },
      // Add timeout to prevent hanging
      signal: AbortSignal.timeout(10000), // 10 seconds
    });    if (!response.ok) {
      logger.warn({
        provider,
        status: response.status,
        statusText: response.statusText,
        url,
        fallbackAction: fallbackIcons[provider] ? 'using_built_in_fallback' : 'using_generic_fallback'
      }, `External icon fetch failed for provider "${provider}" (${response.status}). ${fallbackIcons[provider] ? 'Using built-in fallback icon' : 'Using generic fallback icon'}`);
      return null;
    }const data = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') ?? 'image/svg+xml';
      // Validate that we got SVG content
    const textData = new TextDecoder().decode(data);    if (!textData.includes('<svg')) {
      logger.warn({ 
        provider, 
        url,
        contentLength: textData.length,
        preview: textData.slice(0, 100),
        fallbackAction: fallbackIcons[provider] ? 'using_built_in_fallback' : 'using_generic_fallback'
      }, `Invalid SVG content received for provider "${provider}". ${fallbackIcons[provider] ? 'Using built-in fallback icon' : 'Using generic fallback icon'}`);
      return null;
    }
    
    return {
      data: Buffer.from(data),
      contentType,    };  } catch (error) {
    logger.warn({
      provider,
      url: `https://authjs.dev/img/providers/${provider}.svg`,
      error: error instanceof Error ? error.message : String(error),
      errorType: error instanceof Error ? error.constructor.name : 'Unknown',
      fallbackAction: fallbackIcons[provider] ? 'using_built_in_fallback' : 'using_generic_fallback'
    }, `Network error fetching icon for provider "${provider}": ${error instanceof Error ? error.message : String(error)}. ${fallbackIcons[provider] ? 'Using built-in fallback icon' : 'Using generic fallback icon'}`);
    return null;
  }
}

function getFallbackIcon(provider: string): { data: Buffer; contentType: string } {
  const svgContent = fallbackIcons[provider] ?? genericFallback;
  return {
    data: Buffer.from(svgContent, 'utf-8'),
    contentType: 'image/svg+xml',
  };
}

// Helper function to convert SVG to safe data URL
function svgToDataUrl(svgContent: string): string {
  // Remove any script tags and event handlers for extra security
  const cleanSvg = svgContent
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/javascript:/gi, '');
  
  const base64 = Buffer.from(cleanSvg).toString('base64');
  return `data:image/svg+xml;base64,${base64}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;

  if (!provider) {
    return new NextResponse('Provider parameter is required', { status: 400 });
  }  // Sanitize provider name (prevent path traversal)
  const sanitizedProvider = provider.replace(/[^a-zA-Z0-9-_]/g, '');  if (sanitizedProvider !== provider) {
    logger.warn({
      originalProvider: provider,
      sanitizedProvider,
      clientIP: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'unknown'
    }, `Invalid provider name attempted`);
    return new NextResponse('Invalid provider name', { status: 400 });
  }

  // Clean up expired cache entries occasionally
  if (Math.random() < 0.1) { // 10% chance to clean up
    const now = Date.now();
    for (const [key, value] of iconCache.entries()) {
      if (now - value.timestamp > CACHE_DURATION) {
        iconCache.delete(key);
      }
    }
  }

  // Check cache first
  const cached = iconCache.get(provider);
  if (cached && (Date.now() - cached.timestamp) < CACHE_DURATION) {
    cacheStats.hits++;
    logCacheStats();
    return new NextResponse(new Uint8Array(cached.data), {
      headers: {
        'Content-Type': cached.contentType,
        'Cache-Control': 'public, max-age=86400', // 24 hours
        'X-Cache': 'HIT',
      },
    });
  }

  cacheStats.misses++;

  // Try to fetch from external source
  const external = await fetchExternalIcon(provider);
  
  if (external) {
    cacheStats.externalFetches++;
    
    // Convert SVG to safe data URL
    const svgContent = external.data.toString('utf-8');
    const dataUrl = svgToDataUrl(svgContent);
    const dataUrlBuffer = Buffer.from(dataUrl);

    // Cache the data URL
    iconCache.set(provider, {
      data: dataUrlBuffer,
      contentType: 'text/plain', // Data URL as plain text
      timestamp: Date.now(),
    });

    logCacheStats();

    return new NextResponse(dataUrl, {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'public, max-age=86400', // 24 hours
        'X-Cache': 'MISS',
        'X-Source': 'external',
      },
    });
  }
  // Use fallback icon
  cacheStats.fallbackUses++;
  const fallback = getFallbackIcon(provider);
  const svgContent = fallback.data.toString('utf-8');
  const dataUrl = svgToDataUrl(svgContent);
  const dataUrlBuffer = Buffer.from(dataUrl);
  
  // Log fallback usage for monitoring (but only at debug level unless it's frequent)
  if (cacheStats.fallbackUses % 10 === 1) { // Log every 10th fallback use
    logger.info({ 
      provider, 
      fallbackType: fallbackIcons[provider] ? 'built_in' : 'generic',
      totalFallbackUses: cacheStats.fallbackUses,
      cacheStats
    }, `Using fallback icon for provider "${provider}" (${fallbackIcons[provider] ? 'built-in' : 'generic'}). Total fallback uses: ${cacheStats.fallbackUses}`);
  }
  
  // Cache fallback data URL (shorter duration)
  iconCache.set(provider, {
    data: dataUrlBuffer,
    contentType: 'text/plain',
    timestamp: Date.now(),
  });

  logCacheStats();

  return new NextResponse(dataUrl, {
    headers: {
      'Content-Type': 'text/plain',
      'Cache-Control': 'public, max-age=3600', // 1 hour for fallbacks
      'X-Cache': 'MISS',
      'X-Source': 'fallback',
    },
  });
}
