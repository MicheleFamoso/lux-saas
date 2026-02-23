import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { CreateOperaDto } from './dto/create-opera.dto';
import { UpdateOperaDto } from './dto/update-opera.dto';
import { Opera } from './entities/opera.entity';
import { Foto } from 'src/foto/entities/foto.entity';
import { Categoria } from 'src/categoria/entities/categoria.entity';

@Injectable()
export class OperaService {
  constructor(
    @InjectRepository(Opera)
    private readonly operaRepository: Repository<Opera>,

    @InjectRepository(Foto)
    private readonly fotoRepository: Repository<Foto>,

    // DataSource serve per gestire le transazioni in modo sicuro
    private dataSource: DataSource,
  ) {}

  /**
   * Crea una nuova opera calcolando automaticamente l'indice
   */
  async create(createOperaDto: CreateOperaDto) {
    const { categorieIds, foto, ...datiOpera } = createOperaDto;

    // 1. Trova l'ultimo indice per incrementarlo
    const lastOpera = await this.operaRepository.findOne({
      where: {},
      order: { indice: 'DESC' },
    });

    const prossimoIndice = lastOpera ? lastOpera.indice + 1 : 0;

    // 2. Crea l'istanza con relazioni
    const nuovaOpera = this.operaRepository.create({
      ...datiOpera,
      indice: prossimoIndice,
      foto: foto,
      categoria: categorieIds?.map((id) => ({ id }) as Categoria),
    });

    return await this.operaRepository.save(nuovaOpera);
  }

  /**
   * Ritorna tutte le opere ordinate per indice
   */
  async findAll() {
    return await this.operaRepository.find({
      relations: ['foto', 'categoria'],
      order: { indice: 'ASC' },
    });
  }

  /**
   * Trova una singola opera
   */
  async findOne(id: number) {
    const opera = await this.operaRepository.findOne({
      where: { id },
      relations: ['foto', 'categoria'],
    });

    if (!opera) {
      throw new NotFoundException(`Opera con ID ${id} non trovata`);
    }

    return opera;
  }

  /**
   * Aggiorna i dati di un'opera (escluso l'indice)
   */
  async update(id: number, updateOperaDto: UpdateOperaDto) {
    const { categorieIds, foto, ...datiOpera } = updateOperaDto;

    const opera = await this.findOne(id);

    // Protezione: impediamo modifiche accidentali all'indice da qui
    delete (datiOpera as any).indice;

    Object.assign(opera, datiOpera);

    if (categorieIds) {
      opera.categoria = categorieIds.map((id) => ({ id }) as Categoria);
    }

    if (foto) {
      // Sostituisce l'intero array di foto (grazie al cascade)
      opera.foto = foto.map((f) => this.fotoRepository.create(f));
    }

    return await this.operaRepository.save(opera);
  }

  /**
   * Elimina un'opera e riorganizza gli indici rimanenti
   */
  async remove(id: number) {
    const opera = await this.findOne(id);
    const indiceRimosso = opera.indice;

    await this.operaRepository.remove(opera);

    // Shift indietro di tutti gli indici successivi per non lasciare buchi
    await this.operaRepository
      .createQueryBuilder()
      .update(Opera)
      .set({ indice: () => 'indice - 1' })
      .where('indice > :indice', { indice: indiceRimosso })
      .execute();

    return { message: `Opera #${id} rimossa e indici ricalcolati` };
  }

  /**
   * Sposta un'opera e fa scalare tutte le altre (Logica Drag & Drop)
   */
  async updateIndice(id: number, nuovoIndice: number) {
    const operaDaSpostare = await this.operaRepository.findOneBy({ id });
    if (!operaDaSpostare) throw new NotFoundException('Opera non trovata');

    const vecchioIndice = operaDaSpostare.indice;
    if (vecchioIndice === nuovoIndice) return operaDaSpostare;

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      if (nuovoIndice < vecchioIndice) {
        // Spostamento verso l'alto: le opere in mezzo scendono (+1)
        await queryRunner.manager
          .createQueryBuilder()
          .update(Opera)
          .set({ indice: () => 'indice + 1' })
          .where('indice >= :nuovo AND indice < :vecchio', {
            nuovo: nuovoIndice,
            vecchio: vecchioIndice,
          })
          .execute();
      } else {
        // Spostamento verso il basso: le opere in mezzo salgono (-1)
        await queryRunner.manager
          .createQueryBuilder()
          .update(Opera)
          .set({ indice: () => 'indice - 1' })
          .where('indice > :vecchio AND indice <= :nuovo', {
            vecchio: vecchioIndice,
            nuovo: nuovoIndice,
          })
          .execute();
      }

      // Aggiorna l'indice dell'opera target
      await queryRunner.manager.update(Opera, id, { indice: nuovoIndice });

      await queryRunner.commitTransaction();
      return this.findOne(id); // Ritorna l'opera aggiornata
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }
}
