import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TextractClient,
  AnalyzeDocumentCommand,
  AnalyzeDocumentCommandInput,
  AnalyzeIDCommand,
  AnalyzeIDCommandInput,
  Block,
  IdentityDocument,
} from '@aws-sdk/client-textract';

@Injectable()
export class AwsTextractService {
  private readonly logger = new Logger(AwsTextractService.name);
  private readonly textractClient: TextractClient;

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

    this.textractClient = new TextractClient({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async analyzeDocumentFromS3(
    bucketName: string,
    documentKey: string,
  ): Promise<Block[]> {
    try {
      const input: AnalyzeDocumentCommandInput = {
        Document: {
          S3Object: {
            Bucket: bucketName,
            Name: documentKey,
          },
        },
        FeatureTypes: ['FORMS'], // Extrae campos de formularios estructurados
      };

      const command = new AnalyzeDocumentCommand(input);
      const response = await this.textractClient.send(command);

      this.logger.log(
        `Textract analysis completed for document: ${documentKey}`,
      );

      return response.Blocks || [];
    } catch (error) {
      this.logger.error(
        `Error analyzing document with Textract: ${error.message}`,
        error,
      );
      throw new Error(`Failed to analyze document: ${error.message}`);
    }
  }
  async analyzeIDFromS3(
    bucketName: string,
    documentKey: string,
  ): Promise<IdentityDocument[]> {
    try {
      const input: AnalyzeIDCommandInput = {
        DocumentPages: [
          {
            S3Object: {
              Bucket: bucketName,
              Name: documentKey,
            },
          },
        ],
      };

      const command = new AnalyzeIDCommand(input);
      const response = await this.textractClient.send(command);

      this.logger.log(`AnalyzeID completed for document: ${documentKey}`);

      return response.IdentityDocuments || [];
    } catch (error) {
      this.logger.error(
        `Error analyzing ID with Textract AnalyzeID: ${error.message}`,
        error,
      );
      // No lanzamos error para no romper el flujo principal si esto es solo para comparación
      return [];
    }
  }
}
