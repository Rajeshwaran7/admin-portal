/**
 * Generic Mapper contract separating ORM persistence models, Domain Entities,
 * and outward-facing HTTP Response DTOs.
 */
export interface IMapper<TDomain, TPersistence, TResponseDto> {
  toDomain(record: TPersistence): TDomain;
  toResponseDto(entity: TDomain): TResponseDto;
}
