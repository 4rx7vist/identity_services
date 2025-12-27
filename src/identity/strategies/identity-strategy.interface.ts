import { Block } from '@aws-sdk/client-textract';
import { AwsTextractService } from '../services/aws-textract.service';

export interface ExtractionContext {
    bucketName: string;
    frontS3Key: string;
    backS3Key: string;
    textractService: AwsTextractService;
}

/**
 * Resultado de la extracción de datos del documento.
 * Este es el tipo que devuelven las estrategias internamente.
 * El servicio luego enriquece esta respuesta con transaction_id, etc.
 */
export interface StrategyExtractionResult {
    success: boolean;
    data: Record<string, any>;
    message: string;
}

export interface IdentityStrategy {
    extract(
        frontBlocks: Block[],
        backBlocks: Block[],
        context?: ExtractionContext
    ): Promise<StrategyExtractionResult>;
}
