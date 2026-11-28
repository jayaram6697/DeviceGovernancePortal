FROM node:24-alpine AS frontend
WORKDIR /client
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS publish
WORKDIR /source
COPY DeviceGovernancePlatform.Server/DeviceGovernancePlatform.Server.csproj DeviceGovernancePlatform.Server/
RUN dotnet restore DeviceGovernancePlatform.Server/DeviceGovernancePlatform.Server.csproj
COPY DeviceGovernancePlatform.Server/ DeviceGovernancePlatform.Server/
COPY --from=frontend /client/dist/ DeviceGovernancePlatform.Server/wwwroot/
WORKDIR /source/DeviceGovernancePlatform.Server
RUN dotnet publish DeviceGovernancePlatform.Server.csproj --configuration Release --no-restore --output /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=publish /app/publish/ ./
ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_URLS=http://+:10000
EXPOSE 10000
ENTRYPOINT ["dotnet", "DeviceGovernancePlatform.Server.dll"]
