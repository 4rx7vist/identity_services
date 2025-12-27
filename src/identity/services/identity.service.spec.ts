import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

// Mock de uuid antes de importar IdentityService
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));

// Importar después del mock
import { IdentityService } from './identity.service';
import { AwsS3Service } from './aws-s3.service';
import { AwsTextractService } from './aws-textract.service';
import { AwsRekognitionService } from './aws-rekognition.service';
import { DocumentExtractionRepository } from '../repositories/document-extraction.repository';

describe('IdentityService - Biometría', () => {
  let service: IdentityService;

  const mockS3Service = {
    uploadFile: jest.fn(),
    deleteFile: jest.fn(),
    deleteFiles: jest.fn(),
  };

  const mockRekognitionService = {
    compareFaces: jest.fn(),
  };

  const mockTextractService = {
    analyzeDocumentFromS3: jest.fn(),
  };

  const mockRepository = {
    create: jest.fn(),
    findById: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      if (key === 'AWS_S3_BUCKET_NAME') return 'test-bucket';
      return null;
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IdentityService,
        { provide: AwsS3Service, useValue: mockS3Service },
        { provide: AwsTextractService, useValue: mockTextractService },
        { provide: AwsRekognitionService, useValue: mockRekognitionService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: DocumentExtractionRepository, useValue: mockRepository },
      ],
    }).compile();

    service = module.get<IdentityService>(IdentityService);
  });

  describe('verifyProofOfLive', () => {
    const mockIdImage = {
      buffer: Buffer.from('id-image'),
      originalname: 'id.jpg',
      mimetype: 'image/jpeg',
    } as Express.Multer.File;

    const mockLiveImage = {
      buffer: Buffer.from('live-image'),
      originalname: 'selfie.jpg',
      mimetype: 'image/jpeg',
    } as Express.Multer.File;

    it('debe retornar verified=true y risk_level=LOW cuando match >= 90', async () => {
      // Arrange
      mockS3Service.uploadFile.mockResolvedValueOnce('id-key.jpg');
      mockS3Service.uploadFile.mockResolvedValueOnce('live-key.jpg');
      mockRekognitionService.compareFaces.mockResolvedValueOnce({
        matched: true,
        similarity: 95.5,
        faceMatches: [{ Similarity: 95.5, Face: { Confidence: 99.0 } }],
        unMatchedFaces: [],
      });

      // Act
      const result = await service.verifyProofOfLive(mockIdImage, mockLiveImage);

      // Assert
      expect(result.verified).toBe(true);
      expect(result.risk_level).toBe('LOW');
      expect(result.match_score).toBe(95.5);
      expect(result.liveness_check.status).toBe('PASS');
    });

    it('debe retornar risk_level=MEDIUM cuando match está entre 80-90', async () => {
      // Arrange
      mockS3Service.uploadFile.mockResolvedValue('key.jpg');
      mockRekognitionService.compareFaces.mockResolvedValueOnce({
        matched: true,
        similarity: 85.0,
        faceMatches: [{ Similarity: 85.0, Face: { Confidence: 90.0 } }],
        unMatchedFaces: [],
      });

      // Act
      const result = await service.verifyProofOfLive(mockIdImage, mockLiveImage);

      // Assert
      expect(result.verified).toBe(true);
      expect(result.risk_level).toBe('MEDIUM');
    });

    it('debe retornar verified=false y risk_level=HIGH cuando match < 80', async () => {
      // Arrange
      mockS3Service.uploadFile.mockResolvedValue('key.jpg');
      mockRekognitionService.compareFaces.mockResolvedValueOnce({
        matched: false,
        similarity: 60.0,
        faceMatches: [],
        unMatchedFaces: [{}],
      });

      // Act
      const result = await service.verifyProofOfLive(mockIdImage, mockLiveImage);

      // Assert
      expect(result.verified).toBe(false);
      expect(result.risk_level).toBe('HIGH');
      expect(result.liveness_check.status).toBe('FAIL');
    });

    it('debe limpiar archivos S3 después de la verificación', async () => {
      // Arrange
      mockS3Service.uploadFile.mockResolvedValue('key.jpg');
      mockRekognitionService.compareFaces.mockResolvedValueOnce({
        matched: true,
        similarity: 90,
        faceMatches: [{ Similarity: 90 }],
        unMatchedFaces: [],
      });

      // Act
      await service.verifyProofOfLive(mockIdImage, mockLiveImage);

      // Assert
      expect(mockS3Service.deleteFiles).toHaveBeenCalled();
    });

    it('debe limpiar archivos S3 incluso si hay error', async () => {
      // Arrange
      mockS3Service.uploadFile.mockResolvedValue('key.jpg');
      mockRekognitionService.compareFaces.mockRejectedValueOnce(
        new Error('Rekognition error'),
      );

      // Act & Assert
      await expect(
        service.verifyProofOfLive(mockIdImage, mockLiveImage),
      ).rejects.toThrow();
      expect(mockS3Service.deleteFile).toHaveBeenCalled();
    });
  });
});
