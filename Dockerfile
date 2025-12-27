# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./
COPY tsconfig*.json ./
COPY nest-cli.json ./

# Instalar dependencias
RUN npm ci

# Copiar código fuente
COPY src ./src

# Construir la aplicación
RUN npm run build

# Stage 2: Production
FROM node:20-alpine AS production

WORKDIR /app

# Crear usuario no root para seguridad
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar solo dependencias de producción
RUN npm ci --only=production && npm cache clean --force

# Copiar archivos compilados desde el stage de build
COPY --from=builder /app/dist ./dist

# Cambiar propietario de los archivos
RUN chown -R nestjs:nodejs /app

# Cambiar al usuario no root
USER nestjs

# Exponer el puerto
EXPOSE 3000

# Variable de entorno para el puerto
ENV PORT=3000
ENV NODE_ENV=production

# Comando para iniciar la aplicación
CMD ["node", "dist/main"]

