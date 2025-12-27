import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityController } from './identity.controller';
import { IdentityService } from './services/identity.service';
import { AwsS3Service } from './services/aws-s3.service';
import { AwsTextractService } from './services/aws-textract.service';
import { AwsRekognitionService } from './services/aws-rekognition.service';
import { DocumentExtraction } from './entities/document-extraction.entity';
import { DocumentExtractionRepository } from './repositories/document-extraction.repository';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([DocumentExtraction]),
  ],
  controllers: [IdentityController],
  providers: [
    IdentityService,
    AwsS3Service,
    AwsTextractService,
    AwsRekognitionService,
    DocumentExtractionRepository,
  ],
  exports: [IdentityService, DocumentExtractionRepository],
})
export class IdentityModule {}
