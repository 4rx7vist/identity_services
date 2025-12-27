import { Block } from '@aws-sdk/client-textract';
import { DocumentFrontData, DocumentBackData } from '../dto/extract-document.dto';
import { IdentityStrategy, ExtractionContext, StrategyExtractionResult } from './identity-strategy.interface';
import { Logger } from '@nestjs/common';

export class PassportStrategy implements IdentityStrategy {
    private readonly logger = new Logger(PassportStrategy.name);

    async extract(
        frontBlocks: Block[],
        backBlocks: Block[],
        context?: ExtractionContext,
    ): Promise<StrategyExtractionResult> {
        if (!context) {
            this.logger.error('ExtractionContext is missing for PassportStrategy');
            throw new Error('ExtractionContext is required for PassportStrategy');
        }

        const { bucketName, frontS3Key, textractService } = context;

        this.logger.log('🛂 Using PassportStrategy (AWS AnalyzeID)');

        // Only analyzing Front image for Passport usually contains the MRZ and data
        const frontIdentity = await textractService.analyzeIDFromS3(bucketName, frontS3Key);

        // Default empty data
        const frontData: DocumentFrontData = {
            id_number: undefined,
            surnames: undefined,
            names: undefined,
            nationality: undefined,
            birth_date: undefined,
            expiration_date: undefined,
            birth_place: undefined,
            sex: undefined,
            civil_status: undefined,
            spouse: undefined
        };

        if (frontIdentity.length > 0) {
            const fields = frontIdentity[0].IdentityDocumentFields || [];

            // Helper to find field value safely
            const getField = (type: string) => {
                const field = fields.find(f => f.Type?.Text === type);
                return field?.ValueDetection?.Text;
            };

            // Standard mapping from AnalyzeID fields
            frontData.id_number = getField('DOCUMENT_NUMBER');
            frontData.surnames = getField('LAST_NAME');
            frontData.names = getField('FIRST_NAME');
            if (getField('MIDDLE_NAME')) {
                frontData.names += ' ' + getField('MIDDLE_NAME');
            }
            frontData.birth_date = this.normalizeDate(getField('DATE_OF_BIRTH'));
            frontData.expiration_date = this.normalizeDate(getField('EXPIRATION_DATE'));
            // Passports usually don't have explicit "Place of Birth" field in AnalyzeID easily mapped sometimes, 
            // usually it's inside MRZ info or standard fields.

            // Mapping MRZ if improved logic needed but AnalyzeID does pretty well.

            // Nationality often 3 letter code in MRZ or country field
        }

        // Passports typically don't have a "Back" side with extra data like IDs.
        // We return empty back data.
        const backData: DocumentBackData = {
            father_name: undefined,
            mother_name: undefined,
            civil_status: undefined,
            profession: undefined,
            education: undefined,
            issue_date: undefined,
            issue_place: undefined,
            expiration_date: undefined,
            fingerprint_code: undefined,
            blood_type: undefined,
            donor_status: undefined,
            mrz: undefined
        };

        return {
            success: true,
            data: {
                front: frontData,
                back: backData,
            },
            message: 'Documentos procesados exitosamente (Estrategia Pasaporte)',
        };
    }

    private normalizeDate(dateStr?: string): string | undefined {
        if (!dateStr) return undefined;
        // AWS often returns "YYYY-MM-DD" or "MM/DD/YYYY"
        // Basic normalization if needed, can expand later
        return dateStr;
    }
}
