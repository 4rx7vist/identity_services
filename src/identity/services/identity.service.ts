import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AwsS3Service } from './aws-s3.service';
import { AwsTextractService } from './aws-textract.service';
import { AwsRekognitionService } from './aws-rekognition.service';
import { ExtractDocumentResponseDto } from '../dto/extract-document.dto';
import { ProofOfLiveResponseDto, RiskLevel } from '../dto/proof-of-live-response.dto';
import { Block } from '@aws-sdk/client-textract';
import {
  IdentityStrategy,
  ExtractionContext,
} from '../strategies/identity-strategy.interface';
import { EcuadorIdentityStrategy } from '../strategies/ecuador-identity.strategy';
import { PassportStrategy } from '../strategies/passport.strategy';
import { ColombiaIdentityStrategy } from '../strategies/colombia-identity.strategy';
import { MexicoIdentityStrategy } from '../strategies/mexico-identity.strategy';
import { ChileIdentityStrategy } from '../strategies/chile-identity.strategy';
import { DocumentExtractionRepository } from '../repositories/document-extraction.repository';
import {
  DocumentStatus,
  DetectedCountry,
} from '../entities/document-extraction.entity';

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  private readonly bucketName: string;

  constructor(
    private readonly s3Service: AwsS3Service,
    private readonly textractService: AwsTextractService,
    private readonly rekognitionService: AwsRekognitionService,
    private readonly configService: ConfigService,
    private readonly documentExtractionRepository: DocumentExtractionRepository,
  ) {
    const bucketName = this.configService.get<string>('AWS_S3_BUCKET_NAME');
    if (!bucketName) {
      throw new Error(
        'AWS_S3_BUCKET_NAME is missing. Please check your .env file.',
      );
    }
    this.bucketName = bucketName;
  }

  async extractDocumentData(
    frontImage: Express.Multer.File,
    backImage: Express.Multer.File,
  ): Promise<ExtractDocumentResponseDto> {
    const startTime = Date.now();
    let frontS3Key: string | null = null;
    let backS3Key: string | null = null;

    try {
      // 1. Subir imágenes a S3
      this.logger.log(
        '=== INICIANDO PROCESO DE EXTRACCIÓN (STRATEGY PATTERN) ===',
      );
      this.logger.log('📤 Paso 1: Subiendo imágenes a S3...');
      frontS3Key = await this.s3Service.uploadFile(frontImage, 'kyc-documents');
      backS3Key = await this.s3Service.uploadFile(backImage, 'kyc-documents');
      this.logger.log(`   ✅ Imágenes subidas: ${frontS3Key}, ${backS3Key}`);

      // 2. Procesar con Textract para obtener bloques crudos (necesario para detección)
      this.logger.log('🔍 Paso 2: Análisis inicial con Textract...');
      // Usamos AnalyzeDocument para obtener texto y detectar documento
      const frontBlocks = await this.textractService.analyzeDocumentFromS3(
        this.bucketName,
        frontS3Key,
      );
      // Procesamos el reverso también, aunque para pasaporte podría no ser necesario,
      // pero el router podría necesitar info del reverso para confirmar ID.
      const backBlocks = await this.textractService.analyzeDocumentFromS3(
        this.bucketName,
        backS3Key,
      );
      this.logger.log(
        `   ✅ Textract procesado - Front: ${frontBlocks.length} bloques, Back: ${backBlocks.length} bloques`,
      );

      this.logRawText('FRONT', frontBlocks);
      this.logRawText('BACK', backBlocks);

      // 3. Detectar Estrategia
      const strategy = this.detectStrategy(frontBlocks, backBlocks);
      const strategyName = strategy.constructor.name;
      const detectedCountry = this.mapStrategyToCountry(strategyName);
      this.logger.log(`   🤖 Estrategia detectada: ${strategyName}`);

      // 4. Ejecutar Estrategia
      const context: ExtractionContext = {
        bucketName: this.bucketName,
        frontS3Key: frontS3Key,
        backS3Key: backS3Key,
        textractService: this.textractService,
      };

      const strategyResult = await strategy.extract(frontBlocks, backBlocks, context);
      const processingTimeMs = Date.now() - startTime;

      // 5. Persistir datos en la base de datos (NO borramos las imágenes de S3)
      this.logger.log('💾 Paso 5: Persistiendo datos en la base de datos...');
      const documentExtraction = await this.documentExtractionRepository.create({
        extractedData: strategyResult.data,
        detectedCountry,
        status: DocumentStatus.COMPLETED,
        statusMessage: strategyResult.message,
        frontImageS3Key: frontS3Key,
        backImageS3Key: backS3Key,
        s3BucketName: this.bucketName,
        strategyUsed: strategyName,
        processingTimeMs,
      });

      this.logger.log(
        `   ✅ Datos persistidos con transaction_id: ${documentExtraction.id}`,
      );

      this.logger.log('\n✅ === PROCESO COMPLETADO EXITOSAMENTE ===\n');

      // 6. Retornar respuesta con transaction_id y referencias
      return {
        success: true,
        transaction_id: documentExtraction.id,
        detected_country: detectedCountry,
        status: DocumentStatus.COMPLETED,
        image_references: {
          frontImageS3Key: frontS3Key,
          backImageS3Key: backS3Key,
        },
        data: strategyResult.data,
        message: strategyResult.message,
        created_at: documentExtraction.createdAt,
      };
    } catch (error) {
      this.logger.error(
        `❌ Error procesando documentos: ${error.message}`,
        error,
      );

      // En caso de error, persistimos el fallo pero NO borramos las imágenes
      // para permitir depuración posterior
      if (frontS3Key || backS3Key) {
        try {
          await this.documentExtractionRepository.create({
            extractedData: {},
            detectedCountry: DetectedCountry.UNKNOWN,
            status: DocumentStatus.FAILED,
            statusMessage: error.message,
            frontImageS3Key: frontS3Key ?? undefined,
            backImageS3Key: backS3Key ?? undefined,
            s3BucketName: this.bucketName,
            processingTimeMs: Date.now() - startTime,
          });
        } catch (dbError) {
          this.logger.error(
            `❌ Error persistiendo fallo en base de datos: ${dbError.message}`,
          );
        }
      }

      throw error;
    }
  }

  /**
   * Mapea el nombre de la estrategia al enum DetectedCountry
   */
  private mapStrategyToCountry(strategyName: string): DetectedCountry {
    const mapping: Record<string, DetectedCountry> = {
      EcuadorIdentityStrategy: DetectedCountry.ECUADOR,
      ColombiaIdentityStrategy: DetectedCountry.COLOMBIA,
      MexicoIdentityStrategy: DetectedCountry.MEXICO,
      ChileIdentityStrategy: DetectedCountry.CHILE,
      PassportStrategy: DetectedCountry.PASSPORT,
    };
    return mapping[strategyName] || DetectedCountry.UNKNOWN;
  }

  private detectStrategy(
    frontBlocks: Block[],
    backBlocks: Block[],
  ): IdentityStrategy {
    const allText = [
      ...this.extractText(frontBlocks),
      ...this.extractText(backBlocks),
    ]
      .join(' ')
      .toUpperCase();

    // 1. Detección de Pasaporte (Palabra clave o MRZ en frente)
    if (allText.includes('PASAPORTE') || allText.includes('PASSPORT')) {
      return new PassportStrategy();
    }

    // Detección MRZ simple: líneas largas con <<<< en el frente
    // Pasaportes tienen MRZ en la página de datos (Front).
    const hasMRZFront = frontBlocks.some(
      (b) =>
        b.BlockType === 'LINE' && b.Text?.includes('<<') && b.Text.length > 20,
    );
    if (hasMRZFront) {
      // Podríamos refinar esto si las cédulas tienen MRZ en el frente (raro, suelen tenerlo atrás)
      return new PassportStrategy();
    }

    // 2. Detección por País (Por defecto Ecuador si no se detecta otro)
    if (
      allText.includes('COLOMBIA') ||
      allText.includes('REPUBLICA DE COLOMBIA')
    ) {
      return new ColombiaIdentityStrategy();
    }

    if (
      allText.includes('MEXICO') ||
      allText.includes('ESTADOS UNIDOS MEXICANOS') ||
      allText.includes('INSTITUTO NACIONAL ELECTORAL') ||
      allText.includes('IFE')
    ) {
      return new MexicoIdentityStrategy();
    }

    if (
      allText.includes('CHILE') ||
      allText.includes('REPUBLICA DE CHILE') ||
      allText.includes('REGISTRO CIVIL E IDENTIFICACION')
    ) {
      return new ChileIdentityStrategy();
    }

    // Default: Ecuador
    return new EcuadorIdentityStrategy();
  }

  private extractText(blocks: Block[]): string[] {
    return blocks
      .filter((block) => block.BlockType === 'LINE')
      .map((block) => block.Text || '');
  }

  private logRawText(side: string, blocks: Block[]) {
    const text = this.extractText(blocks).join('\n');
    this.logger.log(
      `\n📄 --- RAW TEXT ${side} ---\n${text}\n--------------------------\n`,
    );
  }

  async verifyProofOfLive(
    idImage: Express.Multer.File,
    liveImage: Express.Multer.File,
  ): Promise<ProofOfLiveResponseDto> {
    let idS3Key: string | null = null;
    let liveS3Key: string | null = null;

    try {
      // 1. Subir imágenes a S3
      this.logger.log('=== INICIANDO VERIFICACIÓN DE PRUEBA DE VIDA ===');
      this.logger.log('📤 Paso 1: Subiendo imágenes a S3...');

      idS3Key = await this.s3Service.uploadFile(idImage, 'kyc-proof-of-live');
      liveS3Key = await this.s3Service.uploadFile(
        liveImage,
        'kyc-proof-of-live',
      );

      this.logger.log(`   ✅ Imágenes subidas: ${idS3Key}, ${liveS3Key}`);

      // 2. Comparar rostros usando AWS Rekognition con imágenes desde S3
      this.logger.log('🔐 Paso 2: Comparando rostros con Rekognition...');

      const comparisonResult = await this.rekognitionService.compareFaces(
        {
          type: 's3',
          s3: {
            bucket: this.bucketName,
            name: idS3Key,
          },
        },
        {
          type: 's3',
          s3: {
            bucket: this.bucketName,
            name: liveS3Key,
          },
        },
        80, // Umbral de similitud del 80%
      );

      this.logger.log(
        `   ✅ Resultado: Coincidencia=${comparisonResult.matched}, Similitud=${comparisonResult.similarity.toFixed(2)}%`,
      );

      // 3. Limpiar archivos temporales de S3
      this.logger.log('🧹 Paso 3: Limpiando archivos temporales...');
      await this.s3Service.deleteFiles([idS3Key, liveS3Key]);

      this.logger.log('\n✅ === VERIFICACIÓN COMPLETADA ===\n');

      // 4. Calcular nivel de riesgo y respuesta
      const matchScore = Math.round(comparisonResult.similarity * 10) / 10;
      const riskLevel = this.calculateRiskLevel(matchScore);
      const verified = matchScore >= 80;
      
      // Obtener confianza del liveness check (basado en la calidad del match)
      const livenessConfidence = this.calculateLivenessConfidence(comparisonResult);

      return {
        verified,
        risk_level: riskLevel,
        match_score: matchScore,
        liveness_check: {
          status: verified ? 'PASS' : 'FAIL',
          confidence: livenessConfidence,
        },
      };
    } catch (error) {
      this.logger.error(
        `❌ Error en verificación de prueba de vida: ${error instanceof Error ? error.message : 'Error desconocido'}`,
        error,
      );

      // Limpiar archivos en caso de error
      if (idS3Key) await this.s3Service.deleteFile(idS3Key);
      if (liveS3Key) await this.s3Service.deleteFile(liveS3Key);

      throw error;
    }
  }

  private calculateRiskLevel(matchScore: number): RiskLevel {
    if (matchScore >= 90) {
      return 'LOW';
    } else if (matchScore >= 80) {
      return 'MEDIUM';
    } else {
      return 'HIGH';
    }
  }

  private calculateLivenessConfidence(comparisonResult: {
    matched: boolean;
    similarity: number;
    faceMatches: any[];
  }): number {
    // Si hay matches, usar la confianza del primer match
    if (comparisonResult.faceMatches.length > 0) {
      const faceMatch = comparisonResult.faceMatches[0];
      // Rekognition devuelve Face.Confidence para la calidad de detección del rostro
      const faceConfidence = faceMatch.Face?.Confidence ?? comparisonResult.similarity;
      return Math.round(faceConfidence * 10) / 10;
    }
    // Si no hay matches, retornar 0
    return 0;
  }
}
