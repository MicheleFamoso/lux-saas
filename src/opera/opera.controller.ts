import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseInterceptors,
} from '@nestjs/common';
import { OperaService } from './opera.service';
import { CreateOperaDto } from './dto/create-opera.dto';
import { UpdateOperaDto } from './dto/update-opera.dto';

@Controller('opera')
// Applichiamo l'interceptor per avere risposte pulite in base alla lingua
@UseInterceptors(new LanguageInterceptor())
export class OperaController {
  constructor(private readonly operaService: OperaService) {}

  @Post()
  create(@Body() createOperaDto: CreateOperaDto) {
    return this.operaService.create(createOperaDto);
  }

  @Get()
  findAll() {
    return this.operaService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.operaService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateOperaDto: UpdateOperaDto) {
    return this.operaService.update(+id, updateOperaDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.operaService.remove(+id);
  }

  /**
   * Rotta dedicata al Drag & Drop
   * Esempio: PATCH /opera/5/reorder
   */
  @Patch(':id/reorder')
  updateOrder(
    @Param('id') id: string,
    @Body('nuovoIndice') nuovoIndice: number,
  ) {
    return this.operaService.updateIndice(+id, nuovoIndice);
  }
}
