import { Injectable } from '@nestjs/common';

export interface HealthCheckResponse {
  status: string;
  timestamp: string;
  service: string;
}

@Injectable()
export class HealthService {
  check(): HealthCheckResponse {
    return { 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      service: 'zelify-identity-api' 
    };
  }
}