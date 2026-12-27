FROM php:8.4-fpm

RUN docker-php-ext-install pdo pdo_mysql

WORKDIR /var/www/html

COPY index.php .

EXPOSE 9000