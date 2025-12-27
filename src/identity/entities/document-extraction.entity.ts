import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Estados posibles de una transacción de extracción de documentos
 */
export enum DocumentStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/**
 * Países soportados para extracción de documentos
 */
export enum DetectedCountry {
  ECUADOR = 'ECUADOR',
  COLOMBIA = 'COLOMBIA',
  MEXICO = 'MEXICO',
  CHILE = 'CHILE',
  PASSPORT = 'PASSPORT', // Pasaportes internacionales
  UNKNOWN = 'UNKNOWN',
}

/**
 * Entidad para almacenar las extracciones de documentos de identidad.
 * Cumple con el Requerimiento 1: Persistencia de datos KYC
 */
@Entity('document_extractions')
export class DocumentExtraction {
  /**
   * Identificador único de la transacción (UUID)
   * Este es el `transaction_id` o `document_id` que se retorna al cliente
   */
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * Datos extraídos del documento en formato JSON estructurado.
   * Contiene la información del frente y reverso del documento.
   * Estructura típica:
   * {
   *   front: { id_number, names, surnames, birth_date, ... },
   *   back: { father_name, mother_name, issue_date, mrz, ... }
   * }
   */
  @Column({ type: 'jsonb' })
  extractedData: Record<string, any>;

  /**
   * País detectado del documento procesado
   */
  @Column({
    type: 'enum',
    enum: DetectedCountry,
    default: DetectedCountry.UNKNOWN,
  })
  detectedCountry: DetectedCountry;

  /**
   * Estado actual de la transacción
   */
  @Column({
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.PENDING,
  })
  status: DocumentStatus;

  /**
   * Mensaje descriptivo del resultado o error
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  statusMessage: string;

  // ==========================================
  // Referencias a imágenes almacenadas en S3
  // ==========================================

  /**
   * Key (path) de la imagen frontal del documento en S3
   * Ejemplo: "kyc-documents/1234-5678-uuid/front.jpg"
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  frontImageS3Key: string;

  /**
   * Key (path) de la imagen trasera del documento en S3
   * Ejemplo: "kyc-documents/1234-5678-uuid/back.jpg"
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  backImageS3Key: string;

  /**
   * Key (path) de la imagen facial extraída del documento en S3
   * Esta imagen se utiliza posteriormente para comparación biométrica
   * Ejemplo: "kyc-documents/1234-5678-uuid/face.jpg"
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  faceImageS3Key: string;

  /**
   * URL firmada temporal para acceder a la imagen frontal
   * Se genera bajo demanda y tiene expiración
   */
  @Column({ type: 'varchar', length: 2000, nullable: true })
  frontImageSignedUrl: string;

  /**
   * URL firmada temporal para acceder a la imagen trasera
   */
  @Column({ type: 'varchar', length: 2000, nullable: true })
  backImageSignedUrl: string;

  /**
   * URL firmada temporal para acceder a la imagen facial
   */
  @Column({ type: 'varchar', length: 2000, nullable: true })
  faceImageSignedUrl: string;

  /**
   * Fecha y hora de expiración de las URLs firmadas
   */
  @Column({ type: 'timestamp', nullable: true })
  signedUrlsExpiresAt: Date;

  // ==========================================
  // Metadatos de la transacción
  // ==========================================

  /**
   * Nombre del bucket S3 donde se almacenan las imágenes
   */
  @Column({ type: 'varchar', length: 255, nullable: true })
  s3BucketName: string;

  /**
   * Dirección IP del cliente que realizó la solicitud
   */
  @Column({ type: 'varchar', length: 45, nullable: true })
  clientIp: string;

  /**
   * User-Agent del cliente que realizó la solicitud
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  userAgent: string;

  /**
   * Estrategia utilizada para la extracción (nombre de la clase)
   * Ejemplo: "EcuadorIdentityStrategy", "PassportStrategy"
   */
  @Column({ type: 'varchar', length: 100, nullable: true })
  strategyUsed: string;

  /**
   * Tiempo de procesamiento en milisegundos
   */
  @Column({ type: 'integer', nullable: true })
  processingTimeMs: number;

  /**
   * Fecha y hora de creación del registro
   */
  @CreateDateColumn({ type: 'timestamp with time zone' })
  createdAt: Date;

  /**
   * Fecha y hora de última actualización del registro
   */
  @UpdateDateColumn({ type: 'timestamp with time zone' })
  updatedAt: Date;
}
