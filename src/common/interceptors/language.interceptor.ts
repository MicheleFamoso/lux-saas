/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class LanguageInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();

    // Legge la lingua dall'header 'accept-language' (es. "it" o "en")
    // Se l'header non c'è, usa l'italiano come default
    const lang =
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      request.headers['accept-language']?.split(',')[0].split('-')[0] || 'it';

    return next.handle().pipe(map((data) => this.processData(data, lang)));
  }

  private processData(data: any, lang: string): any {
    // Se il dato è un array (es. findAll), processa ogni elemento
    if (Array.isArray(data)) {
      return data.map((item) => this.processData(item, lang));
    }

    // Se è un oggetto, cerca le proprietà multilingua
    if (data !== null && typeof data === 'object') {
      const processedObject = {};

      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
          const value = data[key];

          // Se il valore è un oggetto con 'it' e 'en', estrai solo la lingua richiesta
          if (
            value &&
            typeof value === 'object' &&
            'it' in value &&
            'en' in value
          ) {
            processedObject[key] = value[lang] || value['it'];
          }
          // Se è un oggetto annidato (es. le Foto dentro l'Opera), processalo ricorsivamente
          else if (typeof value === 'object') {
            processedObject[key] = this.processData(value, lang);
          } else {
            processedObject[key] = value;
          }
        }
      }
      return processedObject;
    }

    return data;
  }
}
