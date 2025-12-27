# 🔐 Identity Service - KYC & Biometric Verification

<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

Microservicio de verificación de identidad y biometría desarrollado con NestJS. Soporta extracción de datos de documentos de identidad de múltiples países usando AWS Textract y verificación biométrica con AWS Rekognition.

## 📋 Tabla de Contenidos

- [Características](#-características)
- [Arquitectura](#-arquitectura)
- [Requisitos Previos](#-requisitos-previos)
- [Variables de Entorno](#-variables-de-entorno)
- [Instalación](#-instalación)
- [Despliegue con Docker](#-despliegue-con-docker)
- [Endpoints API](#-endpoints-api)
- [Testing](#-testing)
- [Estructura del Proyecto](#-estructura-del-proyecto)

## ✨ Características

### 🌍 Router Inteligente de Documentos
Detecta automáticamente el tipo de documento y país basándose en palabras clave y patrones OCR:

- 🇪🇨 **Ecuador**: Cédula Antigua y Nueva
- 🇨🇴 **Colombia**: Cédula de Hologramas (Amarilla) y Digital (Policarbonato)
- 🇲🇽 **México**: INE/IFE
- 🇨🇱 **Chile**: Cédula de Identidad
- 🌎 **Pasaportes**: Uso de AWS AnalyzeID

### 🔒 Verificación Biométrica
- **Face Comparison**: Comparación facial entre documento y selfie
- **Liveness Detection**: Detección de prueba de vida
- **Risk Assessment**: Evaluación de nivel de riesgo (LOW, MEDIUM, HIGH)

### 💾 Persistencia
- Base de datos PostgreSQL con TypeORM
- Almacenamiento de datos extraídos (JSON estructurado)
- Metadatos de transacciones (timestamp, status, país detectado)
- Referencias a imágenes en S3

## 🏗️ Arquitectura

```
┌─────────────────┐
│   API Gateway   │
│   (NestJS)      │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
┌───▼───┐ ┌──▼────┐
│ KYC   │ │ Bio   │
│Module │ │Module │
└───┬───┘ └──┬────┘
    │        │
┌───▼────────▼───┐
│  AWS Services  │
│ • Textract     │
│ • Rekognition  │
│ • S3           │
└────────────────┘
         │
    ┌────▼────┐
    │PostgreSQL│
    └─────────┘
```

**Patrón Strategy**: Cada país tiene su propia estrategia de extracción de datos.

## 📦 Requisitos Previos

- **Node.js** >= 20.x
- **npm** >= 10.x
- **Docker** >= 24.x y **Docker Compose** >= 2.x
- **Cuenta AWS** con:
  - AWS S3 (bucket configurado)
  - AWS Textract (habilitado)
  - AWS Rekognition (habilitado)
- **PostgreSQL** 16+ (o usar Docker Compose)

## 🔑 Variables de Entorno

Crea un archivo `.env` en la raíz del proyecto con las siguientes variables:

```bash
# Server Configuration
PORT=3000
NODE_ENV=development

# AWS Configuration
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_access_key_here
AWS_SECRET_ACCESS_KEY=your_secret_key_here
AWS_S3_BUCKET_NAME=your_bucket_name

# Database Configuration
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres
DATABASE_NAME=identity_db
```

### Permisos AWS Requeridos

Tu usuario IAM debe tener los siguientes permisos:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "textract:AnalyzeDocument",
        "textract:AnalyzeID"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "rekognition:CompareFaces",
        "rekognition:DetectText"
      ],
      "Resource": "*"
    }
  ]
}
```

## 🚀 Instalación

### Desarrollo Local

```bash
# Clonar el repositorio
git clone <repository-url>
cd identity-service

# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con tus credenciales

# Iniciar base de datos (opcional si usas Docker)
docker run -d \
  --name identity-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=identity_db \
  -p 5432:5432 \
  postgres:16-alpine

# Ejecutar en modo desarrollo
npm run start:dev
```

La aplicación estará disponible en `http://localhost:3000`

## 🐳 Despliegue con Docker

### Usando Docker Compose (Recomendado)

```bash
# Construir y levantar todos los servicios
docker-compose up --build

# Ejecutar en segundo plano
docker-compose up -d

# Ver logs
docker-compose logs -f

# Detener servicios
docker-compose down

# Detener y eliminar volúmenes (⚠️ esto borra la base de datos)
docker-compose down -v
```

### Verificar el Despliegue

```bash
# Health check
curl http://localhost:3000/api/health

# Respuesta esperada:
# {"status":"ok","info":{"database":{"status":"up"}},...}
```

### Docker Compose - Servicios Incluidos

| Servicio | Puerto | Descripción |
|----------|--------|-------------|
| `identity-service` | 3000 | API NestJS |
| `postgres` | 5432 | Base de datos PostgreSQL 16 |

## 📡 Endpoints API

### Documentación Swagger

Accede a la documentación interactiva en:
```
http://localhost:3000/api
```

### Endpoints Principales

#### 1. **Extracción de Documentos**

```http
POST /api/kyc/document/extract
Content-Type: multipart/form-data

Body:
- frontImage: File (JPG/PNG)
- backImage: File (JPG/PNG)
```

**Respuesta:**
```json
{
  "success": true,
  "transaction_id": "550e8400-e29b-41d4-a716-446655440000",
  "detected_country": "ECUADOR",
  "status": "COMPLETED",
  "image_references": {
    "frontImageS3Key": "kyc-documents/uuid-front.jpg",
    "backImageS3Key": "kyc-documents/uuid-back.jpg"
  },
  "data": {
    "front": {
      "id_number": "1234567890",
      "names": "JUAN CARLOS",
      "surnames": "PEREZ GARCIA",
      "birth_date": "1990-05-15",
      "nationality": "ECUATORIANA"
    },
    "back": {
      "father_name": "PEDRO PEREZ",
      "mother_name": "MARIA GARCIA",
      "blood_type": "O+",
      "mrz": "I<ECU..."
    }
  },
  "message": "Documentos procesados exitosamente",
  "created_at": "2025-12-27T10:30:00.000Z"
}
```

#### 2. **Verificación Biométrica**

```http
POST /api/kyc/document/proof_of_live
Content-Type: multipart/form-data

Body:
- idImage: File (Foto del documento)
- liveImage: File (Selfie del usuario)
```

**Respuesta:**
```json
{
  "verified": true,
  "risk_level": "LOW",
  "match_score": 95.5,
  "liveness_check": {
    "status": "PASS",
    "confidence": 99.1
  }
}
```

#### 3. **Health Check**

```http
GET /api/health
```

**Respuesta:**
```json
{
  "status": "ok",
  "info": {
    "database": { "status": "up" }
  }
}
```

## 🧪 Testing

### Ejecutar Tests Unitarios

```bash
# Todos los tests
npm run test

# Tests específicos
npm run test -- --testPathPatterns=aws-rekognition.service.spec
npm run test -- --testPathPatterns=identity.service.spec

# Con cobertura
npm run test:cov
```

### Tests E2E

```bash
npm run test:e2e
```

### Cobertura de Tests

```bash
npm run test:cov
```

Los reportes se generan en `coverage/lcov-report/index.html`

### Tests Disponibles

| Suite | Tests | Descripción |
|-------|-------|-------------|
| `aws-rekognition.service.spec` | 6 | Comparación facial y detección de texto |
| `identity.service.spec` | 5 | Verificación biométrica y cálculo de riesgo |

## 📁 Estructura del Proyecto

```
identity-service/
├── src/
│   ├── identity/                  # Módulo principal KYC
│   │   ├── controllers/           # Controladores REST
│   │   ├── services/              # Lógica de negocio
│   │   │   ├── identity.service.ts
│   │   │   ├── aws-s3.service.ts
│   │   │   ├── aws-textract.service.ts
│   │   │   └── aws-rekognition.service.ts
│   │   ├── strategies/            # Patrón Strategy por país
│   │   │   ├── ecuador-identity.strategy.ts
│   │   │   ├── colombia-identity.strategy.ts
│   │   │   ├── mexico-identity.strategy.ts
│   │   │   ├── chile-identity.strategy.ts
│   │   │   └── passport.strategy.ts
│   │   ├── entities/              # Entidades TypeORM
│   │   │   └── document-extraction.entity.ts
│   │   ├── repositories/          # Capa de datos
│   │   │   └── document-extraction.repository.ts
│   │   └── dto/                   # Data Transfer Objects
│   ├── health/                    # Módulo de health checks
│   └── main.ts                    # Entry point
├── test/                          # Tests E2E
├── docker-compose.yml             # Configuración Docker
├── Dockerfile                     # Imagen de producción
├── .env                           # Variables de entorno (no commited)
└── package.json
```

## 🔧 Comandos Útiles

```bash
# Desarrollo
npm run start:dev          # Modo watch
npm run build              # Compilar TypeScript
npm run start:prod         # Producción

# Linting
npm run lint               # Ejecutar ESLint
npm run format             # Formatear con Prettier

# Base de datos
npm run typeorm migration:run      # Ejecutar migraciones
npm run typeorm migration:revert   # Revertir última migración

# Docker
docker-compose logs -f identity-service  # Ver logs del servicio
docker-compose exec postgres psql -U postgres -d identity_db  # Conectar a DB
```

## 📝 Notas Importantes

- Las imágenes **NO se borran** de S3 después del procesamiento
- Cada transacción genera un `transaction_id` único
- Los datos extraídos se almacenan en PostgreSQL con formato JSON
- Las URLs firmadas de S3 tienen expiración configurable
- El servicio sincroniza automáticamente el esquema de BD en desarrollo

## 🤝 Contribución

Para contribuir al proyecto:

1. Fork el repositorio
2. Crea una rama feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## 📄 Licencia

Este proyecto está bajo la licencia MIT.

## 🆘 Soporte

Para reportar bugs o solicitar features, abre un issue en GitHub.
