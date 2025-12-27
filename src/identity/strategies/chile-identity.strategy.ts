import { Block } from '@aws-sdk/client-textract';
import { DocumentFrontData, DocumentBackData } from '../dto/extract-document.dto';
import { IdentityStrategy, ExtractionContext, StrategyExtractionResult } from './identity-strategy.interface';
import { Logger } from '@nestjs/common';

export class ChileIdentityStrategy implements IdentityStrategy {
    private readonly logger = new Logger(ChileIdentityStrategy.name);

    async extract(
        frontBlocks: Block[],
        backBlocks: Block[],
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        context?: ExtractionContext
    ): Promise<StrategyExtractionResult> {
        this.logger.log('🇨🇱 Using ChileIdentityStrategy');

        const frontData = this.extractFrontData(frontBlocks);
        const backData = this.extractBackData(backBlocks);

        return {
            success: true,
            data: {
                front: frontData,
                back: backData,
            },
            message: 'Documentos procesados exitosamente (Estrategia Chile)',
        };
    }

    private extractFrontData(blocks: Block[]): DocumentFrontData {
        const text = this.extractTextFromBlocks(blocks);
        const lines = text.split('\n').map((line) => line.trim()).filter(line => line.length > 0);

        return {
            id_number: this.extractRun(lines), // RUN
            surnames: this.extractSurnames(lines),
            names: this.extractNames(lines),
            nationality: 'CHILENA', // Implícito
            birth_date: this.extractBirthDate(lines),
            birth_place: undefined,
            sex: this.extractGender(lines),
            civil_status: undefined,
            spouse: undefined,
            expiration_date: this.extractExpiryDate(lines)
        };
    }

    private extractBackData(blocks: Block[]): DocumentBackData {
        const text = this.extractTextFromBlocks(blocks);
        const lines = text.split('\n').map((line) => line.trim()).filter(line => line.length > 0);

        return {
            father_name: undefined,
            mother_name: undefined,
            civil_status: undefined,
            profession: this.extractProfession(lines),
            education: undefined,
            issue_date: this.extractIssueDate(lines),
            issue_place: undefined,
            expiration_date: undefined,
            fingerprint_code: undefined,
            blood_type: undefined,
            donor_status: undefined,
            mrz: this.extractMRZ(lines) // MRZ suele estar al reverso en Chile actual
        };
    }

    // --- Helpers ---

    private extractTextFromBlocks(blocks: Block[]): string {
        const textBlocks = blocks.filter((block) => block.BlockType === 'LINE');
        return textBlocks.map((block) => block.Text || '').join('\n');
    }

    private extractRun(lines: string[]): string | undefined {
        // RUN
        for (const line of lines) {
            if (line.includes('RUN') || line.includes('R.U.N.')) {
                const match = line.match(/\d{1,2}\.\d{3}\.\d{3}[-][0-9Kk]/);
                if (match) return match[0];
            }
            // Busqueda directa formato RUN chileno
            const directMatch = line.match(/\b\d{1,2}\.\d{3}\.\d{3}[-][0-9Kk]\b/);
            if (directMatch) return directMatch[0];
        }
        return undefined;
    }

    private extractSurnames(lines: string[]): string | undefined {
        // APELLIDOS
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('APELLIDOS')) {
                if (i + 1 < lines.length) return lines[i + 1];
                if (i + 2 < lines.length) return lines[i + 2]; // A veces hay basura en medio
            }
        }
        return undefined;
    }

    private extractNames(lines: string[]): string | undefined {
        // NOMBRES
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('NOMBRES')) {
                if (i + 1 < lines.length) return lines[i + 1];
            }
        }
        return undefined;
    }

    private extractBirthDate(lines: string[]): string | undefined {
        // FECHA DE NACIMIENTO
        const datePattern = /\d{2}\s[A-Z]{3}\s\d{4}|\d{2}-\d{2}-\d{4}/;
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('NACIMIENTO')) {
                const match = lines[i].match(datePattern);
                if (match) return match[0];
                if (lines[i + 1]) {
                    const nextMatch = lines[i + 1].match(datePattern);
                    if (nextMatch) return nextMatch[0];
                }
            }
        }
        return undefined;
    }

    private extractGender(lines: string[]): string | undefined {
        // SEXO
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('SEXO')) {
                const content = lines[i].toUpperCase() + (lines[i + 1]?.toUpperCase() || '');
                if (content.includes(' F ') || content.endsWith(' F')) return 'MUJER';
                if (content.includes(' M ') || content.endsWith(' M')) return 'HOMBRE';
            }
        }
        return undefined;
    }

    private extractExpiryDate(lines: string[]): string | undefined {
        // FECHA DE VENCIMIENTO
        const datePattern = /\d{2}\s[A-Z]{3}\s\d{4}|\d{2}-\d{2}-\d{4}/;
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('VENCIMIENTO')) {
                const match = lines[i].match(datePattern);
                if (match) return match[0];
                if (lines[i + 1]) {
                    const nextMatch = lines[i + 1].match(datePattern);
                    if (nextMatch) return nextMatch[0];
                }
            }
        }
        return undefined;
    }

    private extractIssueDate(lines: string[]): string | undefined {
        // FECHA DE EMISION
        const datePattern = /\d{2}\s[A-Z]{3}\s\d{4}|\d{2}-\d{2}-\d{4}/;
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('EMISION') || lines[i].toUpperCase().includes('EMISIÓN')) {
                const match = lines[i].match(datePattern);
                if (match) return match[0];
                if (lines[i + 1]) {
                    const nextMatch = lines[i + 1].match(datePattern);
                    if (nextMatch) return nextMatch[0];
                }
            }
        }
        return undefined;
    }

    private extractProfession(lines: string[]): string | undefined {
        // PROFESION (Al reverso)
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('PROFESION') || lines[i].toUpperCase().includes('PROFESIÓN')) {
                if (i + 1 < lines.length) return lines[i + 1];
            }
        }
        return undefined;
    }

    private extractMRZ(lines: string[]): string | undefined {
        const mrzLines = lines.filter(line => line.includes('<<') && line.length > 20);
        if (mrzLines.length > 0) return mrzLines.join('\n');
        return undefined;
    }
}
