import { ApiProperty } from '@nestjs/swagger';

/**
 * Información de referencias a las imágenes almacenadas en S3
 */
export class ImageReferencesDto {
  @ApiProperty({
    example: 'kyc-documents/550e8400-e29b-41d4-a716-446655440000/front.jpg',
    description: 'Key de la imagen frontal en S3',
  })
  frontImageS3Key?: string;

  @ApiProperty({
    example: 'kyc-documents/550e8400-e29b-41d4-a716-446655440000/back.jpg',
    description: 'Key de la imagen trasera en S3',
  })
  backImageS3Key?: string;

  @ApiProperty({
    example: 'https://bucket.s3.amazonaws.com/kyc-documents/.../front.jpg?...',
    description: 'URL firmada temporal para acceder a la imagen frontal',
    required: false,
  })
  frontImageSignedUrl?: string;

  @ApiProperty({
    example: 'https://bucket.s3.amazonaws.com/kyc-documents/.../back.jpg?...',
    description: 'URL firmada temporal para acceder a la imagen trasera',
    required: false,
  })
  backImageSignedUrl?: string;
}

export class ExtractDocumentResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description:
      'Identificador único de la transacción (UUID). Usar este ID para operaciones posteriores como verificación biométrica.',
  })
  transaction_id: string;

  @ApiProperty({
    example: 'ECUADOR',
    enum: ['ECUADOR', 'COLOMBIA', 'MEXICO', 'CHILE', 'PASSPORT', 'UNKNOWN'],
    description: 'País detectado del documento procesado',
  })
  detected_country: string;

  @ApiProperty({
    example: 'COMPLETED',
    enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'],
    description: 'Estado de la transacción',
  })
  status: string;

  @ApiProperty({
    type: ImageReferencesDto,
    description: 'Referencias a las imágenes almacenadas en S3',
  })
  image_references: ImageReferencesDto;

  @ApiProperty({
    example: {
      front: {
        id_number: '1757093081',
        surnames: 'LEMA YAUCAN',
        names: 'DIEGO ARMANDO',
        nationality: 'ECUATORIANA',
        birth_date: '2005-06-22',
        birth_place: 'PICHINCHA QUITO LA MAGDALENA',
        sex: 'HOMBRE',
        civil_status: 'SOLTERO',
        spouse: null,
        expiration_date: '2034-01-16',
      },
      back: {
        father_name: 'LEMA CAIZA LUIS PATRICIO',
        mother_name: 'YAUCAN CAIN DELIA MONICA',
        civil_status: 'SOLTERO',
        profession: null,
        education: null,
        issue_date: '2024-01-16',
        issue_place: 'QUITO',
        expiration_date: '2034-01-16',
        fingerprint_code: 'A1131A1121',
        blood_type: 'O+',
        donor_status: 'No donante',
        mrz: 'I<ECU0741032423<<<<<17570930810506225M3401169ECU<NO<DONANTE6LEMA<YAUCAN<<DIEGO<ARMANDO<<<<',
      },
    },
  })
  data: {
    front?: DocumentFrontData;
    back?: DocumentBackData;
  } & Partial<UnifiedIdentityData>; // Permitir estructura plana mezclada o separada

  @ApiProperty({ example: 'Documentos procesados exitosamente' })
  message: string;

  @ApiProperty({
    example: '2025-12-27T10:30:00.000Z',
    description: 'Fecha y hora de creación de la transacción',
  })
  created_at: Date;
}

export interface DocumentFrontData {
  // Identificación
  id_number?: string; // Número de Cédula (NUI o No. - son lo mismo)

  // Información personal
  surnames?: string; // Apellidos
  names?: string; // Nombres
  nationality?: string; // Nacionalidad
  birth_date?: string; // Fecha de Nacimiento
  birth_place?: string; // Lugar de Nacimiento
  sex?: string; // Sexo

  // Información adicional (solo en cédula antigua)
  civil_status?: string; // Estado Civil (Solo aparece aquí en la ANTIGUA)
  spouse?: string; // Cónyuge (Solo aparece aquí en la ANTIGUA)

  // Validez del documento (solo en cédula nueva)
  expiration_date?: string; // Fecha Vencimiento (Solo aparece aquí en la NUEVA)
}

export interface DocumentBackData {
  // Información familiar
  father_name?: string; // Nombre del Padre
  mother_name?: string; // Nombre de la Madre

  // Información personal adicional
  civil_status?: string; // Estado Civil (Solo aparece aquí en la NUEVA)

  // Información profesional (solo en cédula antigua)
  profession?: string; // Profesión (Solo en la ANTIGUA)
  education?: string; // Instrucción (Solo en la ANTIGUA)

  // Información de emisión
  issue_date?: string; // Fecha de Emisión
  issue_place?: string; // Lugar de Emisión
  expiration_date?: string; // Fecha de Expiración (Solo aparece aquí en la ANTIGUA)

  // Identificación
  fingerprint_code?: string; // Código Dactilar (Ubicado arriba a la derecha en AMBAS versiones)

  // Información médica (solo en cédula nueva)
  blood_type?: string; // Tipo de Sangre (Solo en la NUEVA)
  donor_status?: string; // Donante (Solo en la NUEVA)

  // Machine Readable Zone (solo en cédula nueva)
  mrz?: string; // Zona de Lectura Mecánica (Texto inferior - Solo en la NUEVA)
}

export interface UnifiedIdentityData {
  id_number?: string;
  surnames?: string;
  names?: string;
  nationality?: string;
  birth_date?: string;
  birth_place?: string;
  sex?: string;
  civil_status?: string;
  spouse?: string;
  father_name?: string;
  mother_name?: string;
  profession?: string;
  education?: string;
  issue_date?: string;
  issue_place?: string;
  expiration_date?: string;
  fingerprint_code?: string;
  blood_type?: string;
  donor_status?: string;
  mrz?: string;
}
