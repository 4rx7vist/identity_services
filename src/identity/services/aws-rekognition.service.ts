import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  RekognitionClient,
  CompareFacesCommand,
  CompareFacesCommandInput,
  DetectTextCommand,
  DetectTextCommandInput,
} from '@aws-sdk/client-rekognition';

interface ImageSource {
  type: 'buffer' | 's3';
  data?: Buffer;
  s3?: {
    bucket: string;
    name: string;
  };
}

type RekognitionImage = {
  Bytes?: Buffer;
  S3Object?: {
    Bucket: string;
    Name: string;
  };
};

@Injectable()
export class AwsRekognitionService {
  private readonly logger = new Logger(AwsRekognitionService.name);
  private readonly rekognitionClient!: RekognitionClient;

  constructor(private readonly configService: ConfigService) {
    const region = this.configService.get<string>('AWS_REGION');
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>(
      'AWS_SECRET_ACCESS_KEY',
    );

    if (!region || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'AWS credentials are missing. Please check your .env file.',
      );
    }

    this.rekognitionClient = new RekognitionClient({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  /**
   * Convierte una fuente de imagen a formato compatible con Rekognition
   */
  private buildImageInput(imageSource: ImageSource | Buffer): RekognitionImage {
    if (Buffer.isBuffer(imageSource)) {
      return { Bytes: imageSource };
    }

    if (imageSource.type === 'buffer') {
      return { Bytes: imageSource.data };
    }

    if (imageSource.type === 's3' && imageSource.s3) {
      return {
        S3Object: {
          Bucket: imageSource.s3.bucket,
          Name: imageSource.s3.name,
        },
      };
    }

    throw new Error('Invalid image source format');
  }

  /**
   * Compara dos imágenes de rostros para verificar si pertenecen a la misma persona
   * @param sourceImage - Buffer o S3Object de la imagen fuente (cédula)
   * @param targetImage - Buffer o S3Object de la imagen objetivo (selfie/live)
   * @returns Similitud y detalles de la comparación
   */
  async compareFaces(
    sourceImage: ImageSource | Buffer,
    targetImage: ImageSource | Buffer,
    similarityThreshold: number = 80,
  ): Promise<{
    matched: boolean;
    similarity: number;
    faceMatches: any[];
    unMatchedFaces: any[];
  }> {
    try {
      const input: CompareFacesCommandInput = {
        SourceImage: this.buildImageInput(sourceImage),
        TargetImage: this.buildImageInput(targetImage),
        SimilarityThreshold: similarityThreshold,
      };

      const command = new CompareFacesCommand(input as CompareFacesCommandInput);
      const response = await this.rekognitionClient.send(command);

      this.logger.log(
        `Face comparison completed. Matches: ${response.FaceMatches?.length || 0}`,
      );

      const matched: boolean = (response.FaceMatches?.length ?? 0) > 0;
      const similarity: number =
        matched && response.FaceMatches?.[0]?.Similarity
          ? response.FaceMatches[0].Similarity
          : 0;

      return {
        matched,
        similarity,
        faceMatches: response.FaceMatches || [],
        unMatchedFaces: response.UnmatchedFaces || [],
      };
    } catch (error) {
      this.logger.error(
        `Error comparing faces with Rekognition: ${error instanceof Error ? error.message : 'Error desconocido'}`,
        error,
      );
      throw new Error(
        `Failed to compare faces: ${error instanceof Error ? error.message : 'Error desconocido'}`,
      );
    }
  }

  /**
   * Detecta y extrae texto de una imagen
   * @param imageSource - Buffer o S3Object de la imagen
   * @returns Texto detectado en la imagen
   */
  async detectText(imageSource: ImageSource | Buffer): Promise<{
    detectedText: string[];
    rawBlocks: any[];
  }> {
    try {
      const input: DetectTextCommandInput = {
        Image: this.buildImageInput(imageSource),
      };

      const command = new DetectTextCommand(input);
      const response = await this.rekognitionClient.send(command);

      const textDetections = response.TextDetections || [];
      const detectedText = textDetections
        .filter((text) => text.Type === 'LINE')
        .map((text) => text.DetectedText || '');

      this.logger.log(
        `Text detection completed. Found ${detectedText.length} text blocks`,
      );

      return {
        detectedText,
        rawBlocks: textDetections,
      };
    } catch (error) {
      this.logger.error(
        `Error detecting text with Rekognition: ${error instanceof Error ? error.message : 'Error desconocido'}`,
        error,
      );
      throw new Error(`Failed to detect text: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }
}
