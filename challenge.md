Prueba Técnica: Evolución de Identity Services
1. Contexto Actual
El candidato recibirá un repositorio con un microservicio funcional (identity-service) desarrollado en NestJS. Este servicio actualmente implementa una arquitectura basada en el Patrón Strategy para procesar documentos de identidad de múltiples países.

Capacidades Actuales:
Router Inteligente: Detecta automáticamente el tipo de documento y el país basándose en palabras clave y patrones OCR.
Estrategias Implementadas:
🇪🇨 Ecuador: Cédula (Antigua y Nueva).
🇨🇴 Colombia: Soporte híbrido para Cédula de Hologramas (Amarilla) y Digital (Policarbonato).
🇲🇽 México: INE/IFE.
🇨🇱 Chile: Cédula de Identidad.
🌎 Pasaportes: Uso de AWS AnalyzeID.
Tecnología: AWS Textract para OCR y AWS S3 para almacenamiento temporal.
2. El Desafío
El objetivo es transformar este servicio "stateless" (sin memoria) en una solución robusta, persistente y segura para KYC (Know Your Customer) y verificación biométrica.

Requerimiento 1: Persistencia y Dockerización
Actualmente, el servicio procesa y devuelve la data, pero no guarda nada. Tarea:

Docker Compose: Configurar un 
docker-compose.yml
 que levante el servicio NestJS y una base de datos PostgreSQL.
ORM: Implementar TypeORM para la interacción con la base de datos.
Datos extraídos del documento (JSON estructurado).
Metadatos de la transacción (timestamp, status, país detectado).
Referencias (URLs firmadas o paths) a las imágenes almacenadas en S3 (Front/Back/Face).

Actualización de Endpoint:
Modificar POST /api/kyc/document/extract.
Ya no debe borrar las imágenes de S3 inmediatamente. Debe persistir la data y retornar una referencia (ej. transaction_id o document_id) en la respuesta.



Requerimiento 2: Verificación Biométrica (Liveness & Match)
Implementar un nuevo módulo de biometría para evitar suplantación de identidad (Spoofing).

Endpoint: POST /api/biometric/verify Input:

document_id: Referencia al documento previamente procesado (donde tenemos la foto del ID recortada).
selfie: Imagen o Video capturado en vivo por el usuario.


Tecnología: Integrar AWS Rekognition.

Face Comparison: Comparar la cara del documento (document_id) contra la selfie.
Liveness Detection:
Implementar prueba de vida usando Amazon Rekognition Face Liveness API.
Debe soportar verificación tanto por Selfie (Imagen estática) como por Video (para validación de movimiento/desafío).
Output Esperado:

{
  "verified": true,        // Decisión final basada en umbrales
  "risk_level": "LOW",     // LOW, MEDIUM, HIGH
  "match_score": 98.5,     // Similitud facial (0-100)
  "liveness_check": {
     "status": "PASS",     // PASS / FAIL
     "confidence": 99.1
  }
}


Requerimiento 3: Documentación y Herramientas
Swagger: Todos los nuevos endpoints deben estar debidamente documentados usando OpenAPI/Swagger.
AWS: Tienes libertad para usar cualquier servicio adicional de AWS que consideres necesario para completar el reto (S3, Rekognition, etc.).
3. Criterios de Evaluación
Se evaluará la solución bajo los siguientes pilares:

Arquitectura: Limpieza del código, uso de patrones (Service, Repository), y segregación de responsabilidades.
Docker: El entorno debe levantarse con un simple docker-compose up sin errores.
AWS Integration: Correcta implementación de los SDKs de Rekognition y S3.
Manejo de Errores: Respuestas HTTP coherentes (400 vs 500) y logs útiles.
Bonus: Tests unitarios para el servicio de biometría.
Entregable: Repositorio Git con la solución implementada y un README.md con instrucciones de despliegue y variables de entorno requeridas.