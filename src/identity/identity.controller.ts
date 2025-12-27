import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFiles,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { IdentityService } from './services/identity.service';
import { ProofOfLiveResponseDto } from './dto/proof-of-live-response.dto';

@ApiTags('Identity - KYC')
@Controller('kyc/document')
export class IdentityController {
  constructor(private readonly identityService: IdentityService) {}

  @Post('extract')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'frontImage', maxCount: 1 },
      { name: 'backImage', maxCount: 1 },
    ]),
  )
  @ApiOperation({
    summary: 'Extract document data from ID card images',
    description:
      'Upload front and back images of an ID card to extract structured data using AWS Textract',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        frontImage: {
          type: 'string',
          format: 'binary',
          description: 'Front side of the ID card image',
        },
        backImage: {
          type: 'string',
          format: 'binary',
          description: 'Back side of the ID card image',
        },
      },
      required: ['frontImage', 'backImage'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Documents processed and persisted successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        transaction_id: {
          type: 'string',
          format: 'uuid',
          example: '550e8400-e29b-41d4-a716-446655440000',
          description:
            'Identificador único de la transacción. Usar este ID para operaciones posteriores como verificación biométrica.',
        },
        detected_country: {
          type: 'string',
          enum: ['ECUADOR', 'COLOMBIA', 'MEXICO', 'CHILE', 'PASSPORT', 'UNKNOWN'],
          example: 'ECUADOR',
          description: 'País detectado del documento procesado',
        },
        status: {
          type: 'string',
          enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'],
          example: 'COMPLETED',
          description: 'Estado de la transacción',
        },
        image_references: {
          type: 'object',
          properties: {
            frontImageS3Key: {
              type: 'string',
              example: 'kyc-documents/550e8400-e29b-41d4-a716-446655440000.jpg',
              description: 'Key de la imagen frontal en S3',
            },
            backImageS3Key: {
              type: 'string',
              example: 'kyc-documents/550e8400-e29b-41d4-a716-446655440001.jpg',
              description: 'Key de la imagen trasera en S3',
            },
          },
        },
        data: {
          type: 'object',
          properties: {
            front: {
              type: 'object',
              properties: {
                id_number: {
                  type: 'string',
                  example: '1757093081',
                  description: 'Número de Cédula (NUI o No. - son lo mismo)',
                },
                surnames: {
                  type: 'string',
                  example: 'LEMA YAUCAN',
                  description: 'Apellidos',
                },
                names: {
                  type: 'string',
                  example: 'DIEGO ARMANDO',
                  description: 'Nombres',
                },
                nationality: {
                  type: 'string',
                  example: 'ECUATORIANA',
                  description: 'Nacionalidad',
                },
                birth_date: {
                  type: 'string',
                  example: '2005-06-22',
                  description: 'Fecha de Nacimiento',
                },
                birth_place: {
                  type: 'string',
                  example: 'PICHINCHA QUITO LA MAGDALENA',
                  description: 'Lugar de Nacimiento',
                },
                sex: { type: 'string', example: 'HOMBRE', description: 'Sexo' },
              },
            },
            back: {
              type: 'object',
              properties: {
                father_name: {
                  type: 'string',
                  example: 'LEMA CAIZA LUIS PATRICIO',
                  description: 'Nombre del Padre',
                },
                mother_name: {
                  type: 'string',
                  example: 'YAUCAN CAIN DELIA MONICA',
                  description: 'Nombre de la Madre',
                },
                mrz: {
                  type: 'string',
                  example: 'I<ECU0741032423...',
                  description: 'Zona de Lectura Mecánica (MRZ)',
                  nullable: true,
                },
              },
            },
          },
        },
        message: {
          type: 'string',
          example: 'Documentos procesados exitosamente',
        },
        created_at: {
          type: 'string',
          format: 'date-time',
          example: '2025-12-27T10:30:00.000Z',
          description: 'Fecha y hora de creación de la transacción',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Missing or invalid files',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - Processing failed',
  })
  async extractDocument(
    @UploadedFiles()
    files: {
      frontImage?: Express.Multer.File[];
      backImage?: Express.Multer.File[];
    },
  ): Promise<any> {
    // Validar que se hayan enviado ambos archivos
    if (!files.frontImage || !files.backImage) {
      throw new HttpException(
        'Se requieren ambos archivos: frontImage y backImage',
        HttpStatus.BAD_REQUEST,
      );
    }

    const frontImage = files.frontImage[0];
    const backImage = files.backImage[0];

    // Validar tipos de archivo
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedMimeTypes.includes(frontImage.mimetype)) {
      throw new HttpException(
        `Tipo de archivo no permitido para frontImage: ${frontImage.mimetype}. Solo se permiten: JPEG, JPG, PNG`,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!allowedMimeTypes.includes(backImage.mimetype)) {
      throw new HttpException(
        `Tipo de archivo no permitido para backImage: ${backImage.mimetype}. Solo se permiten: JPEG, JPG, PNG`,
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.identityService.extractDocumentData(frontImage, backImage);
  }

  @Post('proof_of_live')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'idImage', maxCount: 1 },
      { name: 'liveImage', maxCount: 1 },
    ]),
  )
  @ApiOperation({
    summary: 'Verify proof of live - Face comparison',
    description:
      'Upload ID card image and live selfie to verify that the person in the selfie matches the ID card using AWS Rekognition',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        idImage: {
          type: 'string',
          format: 'binary',
          description: 'Image from the ID card (front side with face)',
        },
        liveImage: {
          type: 'string',
          format: 'binary',
          description: 'Live selfie image of the person',
        },
      },
      required: ['idImage', 'liveImage'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Face comparison completed successfully',
    schema: {
      type: 'object',
      properties: {
        verified: {
          type: 'boolean',
          example: true,
          description: 'Final decision based on thresholds',
        },
        risk_level: {
          type: 'string',
          enum: ['LOW', 'MEDIUM', 'HIGH'],
          example: 'LOW',
          description: 'Risk level assessment',
        },
        match_score: {
          type: 'number',
          example: 98.5,
          description: 'Facial similarity score (0-100)',
        },
        liveness_check: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: ['PASS', 'FAIL'],
              example: 'PASS',
              description: 'Liveness verification status',
            },
            confidence: {
              type: 'number',
              example: 99.1,
              description: 'Confidence level of the liveness check',
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Missing or invalid files',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - Processing failed',
  })
  async proofOfLive(
    @UploadedFiles()
    files: {
      idImage?: Express.Multer.File[];
      liveImage?: Express.Multer.File[];
    },
  ): Promise<ProofOfLiveResponseDto> {
    // Validar que se hayan enviado ambos archivos
    if (!files.idImage || !files.liveImage) {
      throw new HttpException(
        'Se requieren ambos archivos: idImage y liveImage',
        HttpStatus.BAD_REQUEST,
      );
    }

    const idImage = files.idImage[0];
    const liveImage = files.liveImage[0];

    // Validar tipos de archivo
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedMimeTypes.includes(idImage.mimetype)) {
      throw new HttpException(
        `Tipo de archivo no permitido para idImage: ${idImage.mimetype}. Solo se permiten: JPEG, JPG, PNG`,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!allowedMimeTypes.includes(liveImage.mimetype)) {
      throw new HttpException(
        `Tipo de archivo no permitido para liveImage: ${liveImage.mimetype}. Solo se permiten: JPEG, JPG, PNG`,
        HttpStatus.BAD_REQUEST,
      );
    }

    return await this.identityService.verifyProofOfLive(idImage, liveImage);
  }
}
