FROM node:24-bookworm-slim AS frontend
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN VITE_DISABLE_DEMO_PASSWORD_RESET=true npm run build

FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /backend
COPY backend-java/pom.xml ./
COPY backend-java/src ./src
COPY --from=frontend /web/dist ./src/main/resources/static
RUN mvn --batch-mode -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend /backend/target/backend-java-*.jar /app/intervia.jar
ENV SPRING_PROFILES_ACTIVE=hosted
EXPOSE 10000
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=55.0", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/intervia.jar"]
