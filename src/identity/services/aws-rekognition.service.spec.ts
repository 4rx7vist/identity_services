import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AwsRekognitionService } from './aws-rekognition.service';

// Mock del cliente de Rekognition
const mockSend = jest.fn();
jest.mock('@aws-sdk/client-rekognition', () => ({
  RekognitionClient: jest.fn().mockImplementation(() => ({ send: mockSend })),
  CompareFacesCommand: jest.fn().mockImplementation((input) => input),
  DetectTextCommand: jest.fn().mockImplementation((input) => input),
}));

describe('AwsRekognitionService', () => {
  let service: AwsRekognitionService;

  const mockConfigService = {
    get: jest.fn((key: string) => {
      const config: Record<string, string> = {
        AWS_REGION: 'us-east-1',
        AWS_ACCESS_KEY_ID: 'test-key',
        AWS_SECRET_ACCESS_KEY: 'test-secret',
      };
      return config[key];
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AwsRekognitionService,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AwsRekognitionService>(AwsRekognitionService);
  });

  describe('compareFaces', () => {
    it('debe retornar matched=true cuando hay coincidencia facial', async () => {
      // Arrange
      mockSend.mockResolvedValueOnce({
        FaceMatches: [{ Similarity: 95.5, Face: { Confidence: 99.2 } }],
        UnmatchedFaces: [],
      });

      // Act
      const result = await service.compareFaces(
        Buffer.from('source'),
        Buffer.from('target'),
        80,
      );

      // Assert
      expect(result.matched).toBe(true);
      expect(result.similarity).toBe(95.5);
      expect(result.faceMatches).toHaveLength(1);
    });

    it('debe retornar matched=false cuando no hay coincidencia', async () => {
      // Arrange
      mockSend.mockResolvedValueOnce({
        FaceMatches: [],
        UnmatchedFaces: [{ Confidence: 60 }],
      });

      // Act
      const result = await service.compareFaces(
        Buffer.from('source'),
        Buffer.from('target'),
      );

      // Assert
      expect(result.matched).toBe(false);
      expect(result.similarity).toBe(0);
    });

    it('debe soportar imágenes desde S3', async () => {
      // Arrange
      mockSend.mockResolvedValueOnce({
        FaceMatches: [{ Similarity: 88.0 }],
        UnmatchedFaces: [],
      });

      // Act
      const result = await service.compareFaces(
        { type: 's3', s3: { bucket: 'test-bucket', name: 'image.jpg' } },
        { type: 'buffer', data: Buffer.from('target') },
      );

      // Assert
      expect(result.matched).toBe(true);
      expect(result.similarity).toBe(88.0);
    });

    it('debe lanzar error cuando Rekognition falla', async () => {
      // Arrange
      mockSend.mockRejectedValueOnce(new Error('AWS Error'));

      // Act & Assert
      await expect(
        service.compareFaces(Buffer.from('a'), Buffer.from('b')),
      ).rejects.toThrow('Failed to compare faces: AWS Error');
    });
  });

  describe('detectText', () => {
    it('debe extraer texto de una imagen', async () => {
      // Arrange
      mockSend.mockResolvedValueOnce({
        TextDetections: [
          { Type: 'LINE', DetectedText: 'CEDULA DE IDENTIDAD' },
          { Type: 'LINE', DetectedText: '1234567890' },
          { Type: 'WORD', DetectedText: 'ignored' },
        ],
      });

      // Act
      const result = await service.detectText(Buffer.from('image'));

      // Assert
      expect(result.detectedText).toEqual(['CEDULA DE IDENTIDAD', '1234567890']);
      expect(result.rawBlocks).toHaveLength(3);
    });

    it('debe retornar array vacío si no hay texto', async () => {
      // Arrange
      mockSend.mockResolvedValueOnce({ TextDetections: [] });

      // Act
      const result = await service.detectText(Buffer.from('blank'));

      // Assert
      expect(result.detectedText).toEqual([]);
    });
  });
});
