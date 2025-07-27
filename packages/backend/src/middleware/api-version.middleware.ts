import { Request, Response, NextFunction } from 'express';

export interface VersionedRequest extends Request {
  apiVersion: string;
}

/**
 * API versioning middleware that extracts version from URL path or Accept header
 */
export const apiVersionMiddleware = (req: Request, res: Response, next: NextFunction) => {
  let version = 'v1'; // Default version

  // Check URL path for version (e.g., /api/v2/customers)
  const pathMatch = req.path.match(/^\/api\/v(\d+)/);
  if (pathMatch) {
    version = `v${pathMatch[1]}`;
  } else {
    // Check Accept header for version (e.g., Accept: application/vnd.bakery-api.v2+json)
    const acceptHeader = req.headers.accept;
    if (acceptHeader) {
      const versionMatch = acceptHeader.match(/application\/vnd\.bakery-api\.v(\d+)\+json/);
      if (versionMatch) {
        version = `v${versionMatch[1]}`;
      }
    }
  }

  // Validate supported versions
  const supportedVersions = ['v1'];
  if (!supportedVersions.includes(version)) {
    return res.status(400).json({
      error: {
        code: 'UNSUPPORTED_API_VERSION',
        message: `API version ${version} is not supported. Supported versions: ${supportedVersions.join(', ')}`,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] || 'unknown'
      }
    });
  }

  // Add version to request object
  (req as VersionedRequest).apiVersion = version;

  // Set response headers for API version
  res.setHeader('X-API-Version', version);
  res.setHeader('X-Supported-Versions', supportedVersions.join(', '));

  next();
};

/**
 * Middleware to handle API deprecation warnings
 */
export const deprecationWarningMiddleware = (deprecatedVersion: string, sunsetDate?: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const currentVersion = (req as VersionedRequest).apiVersion;
    
    if (currentVersion === deprecatedVersion) {
      res.setHeader('Warning', '299 - "This API version is deprecated"');
      if (sunsetDate) {
        res.setHeader('Sunset', sunsetDate);
      }
    }
    
    next();
  };
};