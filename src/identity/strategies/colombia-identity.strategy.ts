import { Block } from '@aws-sdk/client-textract';
import { DocumentFrontData, DocumentBackData, UnifiedIdentityData } from '../dto/extract-document.dto';
import { IdentityStrategy, ExtractionContext, StrategyExtractionResult } from './identity-strategy.interface';
import { Logger } from '@nestjs/common';

export class ColombiaIdentityStrategy implements IdentityStrategy {
    private readonly logger = new Logger(ColombiaIdentityStrategy.name);

    async extract(
        frontBlocks: Block[],
        backBlocks: Block[],
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        context?: ExtractionContext
    ): Promise<StrategyExtractionResult> {
        this.logger.log('🇨🇴 Using ColombiaIdentityStrategy (Dual Mode - Unified Output)');

        const frontLines = this.extractTextFromBlocks(frontBlocks).split('\n').map(l => l.trim()).filter(l => l.length > 0);
        const backLines = this.extractTextFromBlocks(backBlocks).split('\n').map(l => l.trim()).filter(l => l.length > 0);

        const isDigital = this.detectDigitalId(frontLines, backLines);
        this.logger.log(`🔍 Detected ID Type: ${isDigital ? 'DIGITAL (Polycarbonate)' : 'HOLOGRAMAS (Yellow)'}`);

        let frontData: DocumentFrontData;
        let backData: DocumentBackData;

        try {
            if (isDigital) {
                frontData = this.extractFrontDataDigital(frontLines);
                backData = this.extractBackDataDigital(backLines);
                if (backData.mrz) {
                    this.enrichFromMrz(frontData, backData, backData.mrz);
                }
            } else {
                frontData = this.extractFrontDataHologramas(frontLines);
                backData = this.extractBackDataHologramas(backLines); // Ahora con lógica corregida para Back-Hologramas
            }

            // Fusionar en estructura plana unificada
            const unifiedData: UnifiedIdentityData = {
                ...frontData,
                ...backData,
                // Priorizar campos si existen conflictos (generalmente frontData tiene la data principal)
                id_number: frontData.id_number || (backData.mrz ? this.extractIdFromMrz(backData.mrz) : undefined),
            };

            return {
                success: true,
                data: unifiedData as any, // Cast necesario porque DTO es intersección
                message: 'Documentos procesados exitosamente (Estrategia Colombia)',
            };

        } catch (e) {
            this.logger.error('Error extracting Colombia ID', e);
            throw e;
        }
    }

    private detectDigitalId(frontLines: string[], backLines: string[]): boolean {
        const allText = [...frontLines, ...backLines].join(' ').toUpperCase();
        if (allText.includes('NUIP') || (allText.includes('CÉDULA DE CIUDADANÍA') && allText.includes('DIGITAL'))) return true;
        if (backLines.some(l => l.includes('<<') && l.includes('COL'))) return true;
        return false;
    }

    // --- LOGICA DIGITAL ---
    private extractFrontDataDigital(lines: string[]): DocumentFrontData {
        return {
            id_number: this.extractValueBelowLabel(lines, ['NUIP', 'NUMERO']),
            surnames: this.extractValueBelowLabel(lines, ['APELLIDOS']),
            names: this.extractValueBelowLabel(lines, ['NOMBRES']),
            nationality: 'COL',
            birth_date: this.extractValueBelowLabel(lines, ['FECHA DE NACIMIENTO', 'NACIMIENTO']),
            birth_place: this.extractValueBelowLabel(lines, ['LUGAR DE NACIMIENTO']),
            sex: this.extractValueBelowLabel(lines, ['SEXO']),
            expiration_date: this.extractValueBelowLabel(lines, ['FECHA DE EXPIRACION', 'VENCIMIENTO'])
        };
    }

    private extractBackDataDigital(lines: string[]): DocumentBackData {
        return {
            blood_type: this.extractValueBelowLabel(lines, ['G.S.', 'RH']),
            mrz: this.extractMRZ(lines)
        };
    }

    // --- LOGICA HOLOGRAMAS ---
    private extractFrontDataHologramas(lines: string[]): DocumentFrontData {
        return {
            id_number: this.extractIdNumberHologramas(lines),
            surnames: this.extractValueAboveLabel(lines, ['APELLIDOS']),
            names: this.extractValueAboveLabel(lines, ['NOMBRES']),
            nationality: 'COLOMBIANA',
            // En front a veces aparece fecha nac, pero confiamos mas en la logica especifica
            // Dejamos undefined para llenar con back o logica compleja
        };
    }

    private extractBackDataHologramas(lines: string[]): Partial<UnifiedIdentityData> {
        // CORRECCIÓN IMPORTANTE: En el reverso de la amarilla, las etiquetas a veces están ENCIMA (Label \n Value)
        // Ejemplo Log: FECHA DE NACIMIENTO \n 02-JUN-1997

        const education = undefined;
        const profession = undefined;

        return {
            issue_date: this.extractValueAboveLabel(lines, ['FECHA Y LUGAR DE EXPEDICION'])?.split(' ')[0] || this.extractValueBelowLabel(lines, ['FECHA DE EXPEDICION']), // A veces arriba combinada
            issue_place: this.extractValueAboveLabel(lines, ['FECHA Y LUGAR DE EXPEDICION'])?.replace(/\d.*?\s/, ''), // Remover fecha

            // BIRTH DATE: En back suele ser Label \n Value
            // Pero mi helper extractValueBelowLabel busca Label y devuelve i+1.
            birth_date: this.extractValueBelowLabel(lines, ['FECHA DE NACIMIENTO']),

            // BIRTH PLACE: LUGAR DE NACIMIENTO \n Value?? O Value \n Label?
            // Log usuario: LA CRUZ \n (NARIÑO) \n LUGAR DE NACIMIENTO. -> Value ABOVE Label.
            birth_place: this.extractValueAboveLabelMultiLine(lines, ['LUGAR DE NACIMIENTO']),

            // ESTATURA / GS RH / SEXO
            // Log usuario: 1.67 \n O+ \n M \n ESTATURA \n G.S. RH \n SEXO
            // Son Values ABOVE Label correspondientes.
            // Pero OJO: ESTATURA etiqueta linea 3. Valor linea 0?? No.
            // Estan alineados visualmente. Textract los lee en orden de columna a veces o linea.
            // Asumamos orden de lectura vertical: Value \n Label.

            // ESTATURA / GS RH / SEXO
            // Layout de bloque: Valores primero, Etiquetas después.
            // Por ende, hay que buscar hacia arriba patrones específicos, no solo la línea anterior.
            sex: this.extractSexFromBackHologramas(lines),
            blood_type: this.extractBloodFromBackHologramas(lines),

            fingerprint_code: undefined // Complejo sacar sin coordenadas
        } as Partial<UnifiedIdentityData>;
    }


    // --- HELPERS ---
    private extractTextFromBlocks(blocks: Block[]): string {
        return blocks.filter((block) => block.BlockType === 'LINE').map((block) => block.Text || '').join('\n');
    }

    private extractValueBelowLabel(lines: string[], labels: string[]): string | undefined {
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].toUpperCase();
            if (labels.some(label => line.includes(label))) {
                if (i + 1 < lines.length) return lines[i + 1];
            }
        }
        return undefined;
    }

    private extractValueAboveLabel(lines: string[], labels: string[]): string | undefined {
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].toUpperCase();
            if (labels.some(label => line.includes(label))) {
                if (i > 0) return lines[i - 1];
            }
        }
        return undefined;
    }

    private extractValueAboveLabelMultiLine(lines: string[], labels: string[]): string | undefined {
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].toUpperCase();
            if (labels.some(label => line.includes(label))) {
                if (i > 0) {
                    let val = lines[i - 1];
                    // Si linea -2 existe y no es fecha, concatenar (para "LA CRUZ \n NARIÑO")
                    if (i > 1 && !/\d/.test(lines[i - 2]) && !lines[i - 2].includes('FECHA')) {
                        val = lines[i - 2] + ' ' + val;
                    }
                    return val;
                }
            }
        }
        return undefined;
    }

    private extractSexFromBackHologramas(lines: string[]): string | undefined {
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('SEXO')) {
                // Buscar hacia arriba hasta 5 líneas
                for (let j = 1; j <= 5; j++) {
                    if (i - j < 0) break;
                    const val = lines[i - j].toUpperCase().trim();
                    if (val === 'M' || val === 'HOMBRE') return 'HOMBRE';
                    if (val === 'F' || val === 'MUJER') return 'MUJER';
                }
            }
        }
        return undefined;
    }

    private extractBloodFromBackHologramas(lines: string[]): string | undefined {
        const bloodPattern = /^(O|A|B|AB)\s*[+-]$/i;
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase().includes('G.S.') || lines[i].toUpperCase().includes('RH')) {
                // Buscar hacia arriba hasta 5 líneas
                for (let j = 1; j <= 5; j++) {
                    if (i - j < 0) break;
                    const val = lines[i - j].trim();
                    if (bloodPattern.test(val)) return val;
                }
            }
        }
        return undefined;
    }

    private extractIdNumberHologramas(lines: string[]): string | undefined {
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes('NUMERO') || lines[i].includes('1.')) { // Fallback, buscar formato
                // ... simplificado
            }
        }
        // Reusamos logica previa
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].toUpperCase();
            if (line.includes('NUMERO') || line.includes('NÚMERO')) {
                for (let j = i; j < Math.min(i + 3, lines.length); j++) {
                    const match = lines[j].match(/\d{1,3}[.,]\d{3}[.,]\d{3}(?:[.,]\d{3})?/);
                    if (match) return match[0].replace(/[.,]/g, '');
                    const rawMatch = lines[j].match(/\b\d{8,10}\b/);
                    if (rawMatch) return rawMatch[0];
                }
            }
        }
        return undefined;
    }

    private extractMRZ(lines: string[]): string | undefined {
        const mrzLines = lines.filter(line => line.includes('<<') && line.length > 20);
        return mrzLines.length > 0 ? mrzLines.join('\n') : undefined;
    }

    private enrichFromMrz(front: DocumentFrontData, back: DocumentBackData, mrz: string) {
        const mrzLines = mrz.split('\n');
        if (mrzLines.length >= 3) {
            const line3 = mrzLines[2];
            const parts = line3.split('<<');
            if (parts.length >= 2) {
                const apellidos = parts[0].replace('<', ' ').trim();
                const nombres = parts[1].replace(/<+/g, ' ').trim();
                if (!front.surnames) front.surnames = apellidos;
                if (!front.names) front.names = nombres;
            }
        }
    }

    private extractIdFromMrz(mrz: string): string | undefined {
        // MRZ Line 2 chars 0-9 usually? No, depends on issuer. Colombian NUIP is in MRZ.
        // Usually: 8808213F3101300COL1234567890<9
        // "COL" + Number?
        const match = mrz.match(/COL(\d+)</);
        if (match) return match[1];
        return undefined;
    }
}
