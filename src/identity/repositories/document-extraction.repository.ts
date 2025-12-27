import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DocumentExtraction,
  DocumentStatus,
  DetectedCountry,
} from '../entities/document-extraction.entity';

/**
 * Datos para crear una nueva extracción de documento
 */
export interface CreateDocumentExtractionDto {
  extractedData: Record<string, any>;
  detectedCountry: DetectedCountry;
  status: DocumentStatus;
  statusMessage?: string;
  frontImageS3Key?: string;
  backImageS3Key?: string;
  faceImageS3Key?: string;
  s3BucketName?: string;
  clientIp?: string;
  userAgent?: string;
  strategyUsed?: string;
  processingTimeMs?: number;
}

/**
 * Datos para actualizar URLs firmadas
 */
export interface UpdateSignedUrlsDto {
  frontImageSignedUrl?: string;
  backImageSignedUrl?: string;
  faceImageSignedUrl?: string;
  signedUrlsExpiresAt?: Date;
}

/**
 * Repositorio para gestionar las operaciones de persistencia
 * de las extracciones de documentos de identidad.
 */
@Injectable()
export class DocumentExtractionRepository {
  constructor(
    @InjectRepository(DocumentExtraction)
    private readonly repository: Repository<DocumentExtraction>,
  ) {}

  /**
   * Crea un nuevo registro de extracción de documento
   */
  async create(data: CreateDocumentExtractionDto): Promise<DocumentExtraction> {
    const extraction = this.repository.create(data);
    return this.repository.save(extraction);
  }

  /**
   * Busca una extracción por su ID (transaction_id)
   */
  async findById(id: string): Promise<DocumentExtraction | null> {
    return this.repository.findOne({ where: { id } });
  }

  /**
   * Actualiza el estado de una extracción
   */
  async updateStatus(
    id: string,
    status: DocumentStatus,
    statusMessage?: string,
  ): Promise<DocumentExtraction | null> {
    await this.repository.update(id, { status, statusMessage });
    return this.findById(id);
  }

  /**
   * Actualiza los datos extraídos de un documento
   */
  async updateExtractedData(
    id: string,
    extractedData: Record<string, any>,
  ): Promise<DocumentExtraction | null> {
    await this.repository.update(id, { extractedData });
    return this.findById(id);
  }

  /**
   * Actualiza las URLs firmadas de las imágenes
   */
  async updateSignedUrls(
    id: string,
    urls: UpdateSignedUrlsDto,
  ): Promise<DocumentExtraction | null> {
    await this.repository.update(id, urls);
    return this.findById(id);
  }

  /**
   * Actualiza la referencia de la imagen facial (para biometría)
   */
  async updateFaceImageKey(
    id: string,
    faceImageS3Key: string,
  ): Promise<DocumentExtraction | null> {
    await this.repository.update(id, { faceImageS3Key });
    return this.findById(id);
  }

  /**
   * Obtiene todas las extracciones de un país específico
   */
  async findByCountry(country: DetectedCountry): Promise<DocumentExtraction[]> {
    return this.repository.find({
      where: { detectedCountry: country },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Obtiene las extracciones más recientes
   */
  async findRecent(limit: number = 10): Promise<DocumentExtraction[]> {
    return this.repository.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Obtiene extracciones por estado
   */
  async findByStatus(status: DocumentStatus): Promise<DocumentExtraction[]> {
    return this.repository.find({
      where: { status },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Elimina una extracción por su ID
   */
  async delete(id: string): Promise<boolean> {
    const result = await this.repository.delete(id);
    return result.affected ? result.affected > 0 : false;
  }

  /**
   * Verifica si existe una extracción con el ID dado
   */
  async exists(id: string): Promise<boolean> {
    const count = await this.repository.count({ where: { id } });
    return count > 0;
  }
}
