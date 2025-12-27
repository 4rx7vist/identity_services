import { Block } from '@aws-sdk/client-textract';
import { DocumentFrontData, DocumentBackData } from '../dto/extract-document.dto';
import { IdentityStrategy, ExtractionContext, StrategyExtractionResult } from './identity-strategy.interface';
import { Logger } from '@nestjs/common';

export class MexicoIdentityStrategy implements IdentityStrategy {
    private readonly logger = new Logger(MexicoIdentityStrategy.name);

    async extract(
        frontBlocks: Block[],
        backBlocks: Block[],
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        context?: ExtractionContext
    ): Promise<StrategyExtractionResult> {
        this.logger.log('🇲🇽 Using MexicoIdentityStrategy');

        const frontData = this.extractFrontData(frontBlocks);
        const backData = this.extractBackData(backBlocks);

        return {
            success: true,
            data: {
                front: frontData,
                back: backData,
            },
            message: 'Documentos procesados exitosamente (Estrategia México)',
        };
    }

    private extractFrontData(blocks: Block[]): DocumentFrontData {
        const text = this.extractTextFromBlocks(blocks);
        const lines = text.split('\n').map((line) => line.trim()).filter(line => line.length > 0);

        return {
            id_number: this.extractClaveElector(lines) || this.extractCurp(lines), // INE usa Clave Elector o CURP
            surnames: this.extractSurnames(lines),
            names: this.extractNames(lines),
            nationality: 'MEXICANA', // Implícito
            birth_date: this.extractBirthDate(lines),
            birth_place: undefined,
            sex: this.extractGender(lines),
            civil_status: undefined,
            spouse: undefined,
            expiration_date: this.extractExpiryDate(lines) // Vigencia
        };
    }

    private extractBackData(blocks: Block[]): DocumentBackData {
        const text = this.extractTextFromBlocks(blocks);
        const lines = text.split('\n').map((line) => line.trim()).filter(line => line.length > 0);

        return {
            father_name: undefined,
            mother_name: undefined,
            civil_status: undefined,
            profession: undefined,
            education: undefined,
            issue_date: undefined, // Emisión suele estar al frente
            issue_place: undefined,
            expiration_date: undefined,
            fingerprint_code: undefined,
            blood_type: undefined,
            donor_status: undefined,
            mrz: this.extractMRZ(lines)
        };
    }

    // --- Helpers ---

    private extractTextFromBlocks(blocks: Block[]): string {
        const textBlocks = blocks.filter((block) => block.BlockType === 'LINE');
        return textBlocks.map((block) => block.Text || '').join('\n');
    }

    private extractClaveElector(lines: string[]): string | undefined {
        // CLAVE DE ELECTOR
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('ELECTOR')) {
                // Buscar en la misma línea o siguientes un código alfanumérico largo
                for (let j = i; j < Math.min(i + 3, lines.length); j++) {
                    const match = lines[j].match(/[A-Z]{6}\d{8}[A-Z]\d{3}/) || lines[j].match(/[A-Z]{4,6}\d{6,14}[A-Z0-9]*/);
                    if (match) return match[0];
                }
            }
        }
        return undefined;
    }

    private extractCurp(lines: string[]): string | undefined {
        // CURP
        const curpPattern = /[A-Z]{4}\d{6}[HM][A-Z]{2}[A-Z]{3}[A-Z0-9]\d/;
        for (const line of lines) {
            if (line.includes('CURP')) {
                const match = line.match(curpPattern);
                if (match) return match[0];
            }
            // Busqueda directa
            const directMatch = line.match(curpPattern);
            if (directMatch) return directMatch[0];
        }
        return undefined;
    }

    private extractSurnames(lines: string[]): string | undefined {
        // INE suele tener:
        // NOMBRE
        // APELLIDO PATERNO
        // APELLIDO MATERNO
        // NOMBRES
        // O solo "NOMBRE completol" en antiguas

        // Estrategia: Buscar "NOMBRE" y asumir estructura o buscar lineas en mayusculas seguidas
        // Es complejo sin OCR de coordenadas exactas, pero intentamos heuristica.

        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase() === 'NOMBRE') {
                // Siguientes 2 líneas suelen ser Apellido Paterno y Materno
                if (i + 2 < lines.length) {
                    return lines[i + 1] + ' ' + lines[i + 2];
                }
            }
        }
        return undefined;
    }

    private extractNames(lines: string[]): string | undefined {
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase() === 'NOMBRE') {
                // La línea 3 después de NOMBRE suele ser el nombre de pila
                if (i + 3 < lines.length) {
                    return lines[i + 3];
                }
            }
        }
        return undefined;
    }

    private extractBirthDate(lines: string[]): string | undefined {
        // FECHA DE NACIMIENTO
        const datePattern = /\d{2}[\/\-]\d{2}[\/\-]\d{4}/;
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
        // SEXO H o M
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('SEXO')) {
                const content = lines[i].toUpperCase() + (lines[i + 1]?.toUpperCase() || '');
                if (content.includes(' M ') || content.endsWith(' M')) return 'MUJER'; // En algunos paises M es Mujer, pero en Mexico H es Hombre y M es Mujer
                if (content.includes(' H ') || content.endsWith(' H')) return 'HOMBRE';
            }
        }
        return undefined;
    }

    private extractExpiryDate(lines: string[]): string | undefined {
        // VIGENCIA
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('VIGENCIA')) {
                const yearPattern = /\d{4}/; // A veces solo dice "2024"
                const match = lines[i].match(yearPattern);
                if (match) return match[0];
                if (lines[i + 1]) {
                    const nextMatch = lines[i + 1].match(yearPattern);
                    if (nextMatch) return nextMatch[0];
                }
            }
        }
        return undefined;
    }

    private extractMRZ(lines: string[]): string | undefined {
        // INE tiene MRZ en la parte trasera a veces, o códigos similares.
        const mrzLines = lines.filter(line => line.startsWith('I<') || (line.includes('<<') && line.length > 20));
        if (mrzLines.length > 0) return mrzLines.join('\n');
        return undefined;
    }
}
